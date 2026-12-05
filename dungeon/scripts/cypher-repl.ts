// scripts/cypher-repl.ts
import { resolveMacroPayload, type MacroAst } from "../src/gen/kernel";

const wsUrl = Bun.env.DUNGEON_WS_URL ?? "ws://localhost:4000";
const ws = new WebSocket(wsUrl);
let activeHero = Bun.env.HERO_ID ?? "h0";

const pending = new Map<string, (msg: any) => void>();
let reqSeq = 0;

ws.onmessage = (ev) => {
  const msg = JSON.parse(String(ev.data));
  if (msg.reqId && pending.has(msg.reqId)) {
    const resolve = pending.get(msg.reqId)!;
    pending.delete(msg.reqId);
    resolve(msg);
    return;
  }

  // Uncorrelated responses / broadcasts
  let handled = false;
  if (msg.type === "CYPHER_RESULT") {
    console.table(msg.rows);
    handled = true;
  } else if (msg.type === "STATE") {
    const r = msg.room;
    console.log(`\n[${msg.heroId}] ${r.zone.name} (${r.zone.id}) | Escaped: ${msg.escaped}`);
    console.log(`  Inventory: ${r.inventory.map((i: any) => `${i.name} (${i.id})`).join(", ") || "Empty"}`);
    console.log(`  Commands:`);
    for (const c of r.commands) {
      console.log(`    - [${c.disabled ? "LOCKED" : c.type}] ${c.label} (target: ${c.targetId})`);
    }
    handled = true;
  } else if (msg.type === "LEVEL_LOADED") {
    console.log(`Loaded new level with ${msg.roster.length} heroes.`);
    handled = true;
  } else if (msg.type === "ERROR") {
    console.error("Error:", msg.message);
    handled = true;
  }
  if (handled) {
    process.stdout.write(`\n${activeHero}> `);
  }
};

await new Promise<void>((res) => (ws.onopen = () => res()));
console.log(`Connected to ${wsUrl} (active hero: ${activeHero}). Type ':help' or raw Cypher.`);

function rpc(payload: Record<string, unknown>): Promise<any> {
  const reqId = `repl-${++reqSeq}`;
  return new Promise((resolve) => {
    pending.set(reqId, resolve);
    ws.send(JSON.stringify({ ...payload, reqId }));
  });
}

process.stdout.write(`${activeHero}> `);
for await (const line of console) {
  const trimmed = line.trim();
  if (!trimmed) {
    process.stdout.write(`${activeHero}> `);
    continue;
  }
  if (trimmed === "exit" || trimmed === "quit") break;

  if (trimmed.startsWith(":")) {
    const [verb, ...tokens] = trimmed.split(/\s+/);

    // Local hero-context switchers (:use h1 or shorthand :h1 / :h_cleric)
    if (verb === ":use" && tokens[0]) {
      activeHero = tokens[0];
      console.log(`Switched active hero -> ${activeHero}`);
      process.stdout.write(`${activeHero}> `);
      continue;
    }
    if (verb && verb !== ":help" && /^:h[\d_]\w*$/.test(verb)) {
      activeHero = verb.slice(1);
      console.log(`Switched active hero -> ${activeHero}`);
      process.stdout.write(`${activeHero}> `);
      continue;
    }

    // Dynamic :help queried live from :Macro AST nodes in RelateDB
    if (verb === ":help") {
      const res = await rpc({
        type: "CYPHER",
        cypher: "MATCH (m:Macro) RETURN m.usage AS usage, m.description AS description ORDER BY m.verb",
      });
      console.log("\nLoaded Graph DSL Macros (plus :use <heroId> / :h0 / :h1):");
      for (const r of res.rows ?? []) {
        const usage = Array.isArray(r) ? r[0] : r.usage;
        const desc = Array.isArray(r) ? r[1] : r.description;
        console.log(`  ${String(usage).padEnd(32)} ${desc}`);
      }
      console.log("");
      process.stdout.write(`${activeHero}> `);
      continue;
    }

    // Look up :Macro AST node in RelateDB and expand it
    const astRes = await rpc({
      type: "CYPHER",
      cypher: `
        MATCH (m:Macro {verb: $verb})
        OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg)
        RETURN m.mode AS mode,
               m.commandType AS commandType,
               m.cypher AS cypher,
               collect({ pos: r.pos, name: a.name }) AS args
      `,
      params: { verb },
    });

    const row = astRes.rows?.[0];
    if (!row) {
      console.log(`Unknown macro '${verb}'. Type ':help' or define it via CREATE (:Macro ...).`);
      process.stdout.write(`${activeHero}> `);
      continue;
    }

    const ast: MacroAst = Array.isArray(row)
      ? { mode: row[0], commandType: row[1], cypher: row[2], args: row[3] }
      : { mode: row.mode, commandType: row.commandType, cypher: row.cypher, args: row.args };

    const envelope = resolveMacroPayload(ast, tokens, activeHero);
    ws.send(JSON.stringify(envelope));
    continue;
  }

  // Raw Cypher passthrough
  ws.send(JSON.stringify({ type: "CYPHER", cypher: trimmed }));
}

ws.close();
