// scripts/cypher-repl.ts
import { ReplSession } from "../src/kernel/repl-session";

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

  // Uncorrelated broadcasts
  if (msg.type === "EVENT") {
    console.log(`\n[EVENT] ${msg.reason}${msg.summary ? `: ${msg.summary}` : ""}`);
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

const session = new ReplSession({
  mode: "remote",
  getActiveHeroId: () => activeHero,
  setActiveHeroId: (id) => {
    activeHero = id;
  },
  sendEnvelope: (payload) => rpc(payload),
});

process.stdout.write(`${activeHero}> `);
let buffer = "";
for await (const line of console) {
  const trimmed = line.trim();
  if (trimmed === "exit" || trimmed === "quit") {
    if (buffer) {
      const res = await session.execute(buffer);
      if (res.output) console.log(res.output);
      else if (res.error) console.error(`Error: ${res.error}`);
    }
    break;
  }

  // Command lines execute immediately, flush any pending Cypher first
  if (trimmed.startsWith(":")) {
    if (buffer) {
      const res = await session.execute(buffer);
      if (res.output) console.log(res.output);
      else if (res.error) console.error(`Error: ${res.error}`);
      buffer = "";
    }

    if (trimmed === ":help") {
      console.log(`REPL commands:
  :help            Show this help
  :solve [options] Run autonomous swarm solver (--cypher, --expand, --step <s|ms>, stop)
  :step [duration] Set or inspect swarm step speed (e.g. :step 0.5, :step 200ms)
  :use <hero>      Switch active hero
  :h0, :h1, ...     Shorthand hero switch
  :file <path>     Source a Cypher file
  :macros          List Macro nodes in the graph
  exit / quit      Leave REPL`);
      process.stdout.write(`\n${activeHero}> `);
      continue;
    }

    if (trimmed.startsWith(":macros")) {
      const parts = trimmed.split(/\s+/);
      const pack = parts[1];
      const query = pack
        ? `MATCH (p:KernelPack {name: '${pack.replace(/'/g, "\\'")}'})-[:CONTAINS]->(m:Macro) RETURN m.verb AS verb, m.usage AS usage, m.description AS description ORDER BY m.verb`
        : `MATCH (m:Macro) RETURN m.verb AS verb, m.usage AS usage, m.description AS description ORDER BY m.verb`;
      const res = await session.execute(query);
      if (res.error) {
        console.error(`Error: ${res.error}`);
      } else {
        const rows = res.data ?? [];
        if (rows.length === 0) {
          console.log("No macros found");
        } else {
          console.log(`Macros${pack ? ` for pack '${pack}'` : ''}:`);
          for (const r of rows) {
            const rawUsage = r.usage ?? '';
            const usage = rawUsage.startsWith(r.verb) ? rawUsage.slice(r.verb.length).trim() : rawUsage;
            const desc = r.description ? ` — ${r.description}` : '';
            console.log(`  ${r.verb}  ${usage}${desc}`);
          }
        }
      }
      process.stdout.write(`\n${activeHero}> `);
      continue;
    }

    if (trimmed.startsWith(":file")) {
      const rawPath = trimmed.slice(5).trim();
      const path = rawPath.replace(/^["']|["']$/g, "").trim();
      if (!path) {
        console.error("Usage: :file <path>");
        process.stdout.write(`\n${activeHero}> `);
        continue;
      }
      try {
        const file = Bun.file(path);
        if (!(await file.exists())) {
          console.error(`File not found: ${path}`);
          process.stdout.write(`\n${activeHero}> `);
          continue;
        }
        const text = await file.text();
        const res = await rpc({ type: "RUN_SCRIPT", script: text });
        if (res.type === "ERROR" || res.error || res.message) {
          console.error(`Error: ${res.message ?? res.error}`);
        } else {
          console.log(`Successfully executed script from ${path}`);
        }
      } catch (e) {
        console.error(`Error loading file: ${e instanceof Error ? e.message : String(e)}`);
      }
      process.stdout.write(`\n${activeHero}> `);
      continue;
    }

    const res = await session.execute(trimmed);
    if (res.output) console.log(res.output);
    else if (res.error) console.error(`Error: ${res.error}`);
    process.stdout.write(`\n${activeHero}> `);
    continue;
  }

  // Empty line flushes buffer
  if (trimmed === "" && buffer) {
    const res = await session.execute(buffer);
    if (res.output) console.log(res.output);
    else if (res.error) console.error(`Error: ${res.error}`);
    buffer = "";
    process.stdout.write(`\n${activeHero}> `);
    continue;
  }

  // Accumulate Cypher
  buffer = buffer ? buffer + "\n" + line : line;

  if (trimmed.endsWith(";")) {
    const res = await session.execute(buffer);
    if (res.output) console.log(res.output);
    else if (res.error) console.error(`Error: ${res.error}`);
    buffer = "";
    process.stdout.write(`\n${activeHero}> `);
  } else {
    process.stdout.write("... ");
  }
}

ws.close();
