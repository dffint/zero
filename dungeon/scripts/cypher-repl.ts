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
for await (const line of console) {
  const trimmed = line.trim();
  if (trimmed === "exit" || trimmed === "quit") break;

  const res = await session.execute(trimmed);
  if (res.output) {
    console.log(res.output);
  } else if (res.error) {
    console.error(`Error: ${res.error}`);
  }
  process.stdout.write(`\n${activeHero}> `);
}

ws.close();
