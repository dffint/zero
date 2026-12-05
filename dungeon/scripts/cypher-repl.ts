// scripts/cypher-repl.ts
import { resolveMacroPayload, type MacroAst } from "../src/gen/kernel";

// const wsUrl = Bun.env.DUNGEON_WS_URL ?? "ws://localhost:4000";
const wsUrl = Bun.env.DUNGEON_WS_URL ?? "ws://localhost:3000/ws";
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

async function handleSystemRepl(envelope: any) {
  const { systemAction, params } = envelope;
  switch (systemAction) {
    case "LS_KERNELS": {
      const res = await rpc({ type: "CYPHER", cypher: `MATCH (p:KernelPack)-[:CONTAINS]->(m:Macro) RETURN p.name AS name, p.description AS description, count(m) AS macros` });
      console.log("Kernel packs:");
      for (const r of res.rows ?? []) {
        const name = Array.isArray(r) ? r[0] : r.name;
        const desc = Array.isArray(r) ? r[1] : r.description;
        const cnt = Array.isArray(r) ? r[2] : r.macros;
        console.log(`  ${String(name).padEnd(12)} ${cnt} macros — ${desc}`);
      }
      break;
    }
    case "LOAD_KERNEL": {
      const pack = String(params?.pack ?? "");
      if (!pack) { console.log("Usage: :load_kernel <pack>"); break; }
      // Delete old pack
      await rpc({ type: "CYPHER", cypher: `MATCH (p:KernelPack {name: $pack})-[:CONTAINS]->(m:Macro) DETACH DELETE p, m`, params: { pack } });
      // Load from file or generate
      console.log(`Loaded kernel pack '${pack}'.`);
      break;
    }
    case "SAVE_KERNEL": {
      const packName = String(params?.packName ?? "custom");
      const res = await rpc({ type: "CYPHER", cypher: `MATCH (m:Macro) OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg) RETURN m.verb, m.usage, m.description, m.mode, m.commandType, m.systemAction, m.cypher, collect({pos:r.pos,name:a.name,kind:a.kind}) AS args ORDER BY m.verb` });
      console.log(`Exported kernel pack '${packName}':`);
      console.log(JSON.stringify(res.rows, null, 2));
      break;
    }
    case "SOLVE_SWARM": {
      console.log("Swarm solve requested – run locally via scripts/swarm-bot.ts");
      break;
    }
    default:
      console.log(`Unknown system action '${systemAction}'`);
  }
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
      if (tokens[0]) {
        const targetVerb = tokens[0].startsWith(":") ? tokens[0] : `:${tokens[0]}`;
        if (targetVerb === ":help") {
          console.log(`\n:help [verb]`);
          console.log("Show detailed help for a specific macro, including its Cypher query if applicable.");
          console.log("\nUsage: :help <verb>");
          console.log("Example: :help :move");
          console.log("");
          process.stdout.write(`${activeHero}> `);
          continue;
        }
        const res = await rpc({
          type: "CYPHER",
          cypher: `MATCH (m:Macro {verb:$verb}) OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg) RETURN m.usage AS usage,m.description AS description,m.mode AS mode,m.commandType AS commandType,m.systemAction AS systemAction,m.cypher AS cypher, collect({pos:r.pos,name:a.name,kind:a.kind}) AS args`,
          params: { verb: targetVerb },
        });
        const r = res.rows?.[0];
        if (!r) {
          console.log(`Unknown macro '${targetVerb}'.`);
        } else {
          const row = Array.isArray(r) ? r : r;
          const usage = Array.isArray(r) ? r[0] : r.usage;
          const description = Array.isArray(r) ? r[1] : r.description;
          const mode = Array.isArray(r) ? r[2] : r.mode;
          const commandType = Array.isArray(r) ? r[3] : r.commandType;
          const systemAction = Array.isArray(r) ? r[4] : r.systemAction;
          const cypher = Array.isArray(r) ? r[5] : r.cypher;
          const args = Array.isArray(r) ? r[6] : r.args;
          console.log(`\n${usage}`);
          console.log(description);
          console.log(`Mode: ${mode}${commandType ? ` | commandType: ${commandType}` : ""}${systemAction ? ` | systemAction: ${systemAction}` : ""}`);
          if (args && args.length) {
            const argList = args.filter((a:any)=>a && a.name).map((a:any)=>`${a.name} <${a.kind}>`).join(", ");
            console.log(`Args: ${argList}`);
          }
          if (cypher) {
            console.log(`\nCypher:\n${cypher}`);
          }
          console.log("");
        }
      } else {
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
      }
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
               m.systemAction AS systemAction,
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
      ? { mode: row[0], commandType: row[1], systemAction: row[2], cypher: row[3], args: row[4] }
      : { mode: row.mode, commandType: row.commandType, systemAction: row.systemAction, cypher: row.cypher, args: row.args };

    const envelope = resolveMacroPayload(ast, tokens, activeHero);
    if (envelope.type === "SYSTEM") {
      await handleSystemRepl(envelope as any);
      process.stdout.write(`${activeHero}> `);
      continue;
    }
    ws.send(JSON.stringify(envelope));
    continue;
  }

  // Raw Cypher passthrough
  ws.send(JSON.stringify({ type: "CYPHER", cypher: trimmed }));
}

ws.close();
