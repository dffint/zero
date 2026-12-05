// scripts/agent-server.ts
import { readFileSync } from "node:fs";
import { DungeonBus } from "../src/bus";
import { DungeonRepository } from "../src/db/queries";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { kernelToCypher } from "../src/gen/kernel";
import { AgentBridge } from "../src/net/agent-bridge";

export interface AgentServerOptions {
  port?: number;
  seed?: string;
  rooms?: number;
  cypherFile?: string;
}

export async function startAgentServer(opts: AgentServerOptions = {}) {
  const port = opts.port ?? 4000;
  let cypherScript: string;
  if (opts.cypherFile) {
    const fileCypher = readFileSync(opts.cypherFile, "utf-8");
    // Ensure kernel DSL is present even for pre-built files
    cypherScript = `MATCH (n) DETACH DELETE n;\n${kernelToCypher()}\n${fileCypher}`;
  } else {
    cypherScript = dungeonToCypher(generateDungeon(opts.seed ?? "ws-arena-01", opts.rooms ?? 8));
  }

  const driver = await RelateWasmDriver.create(cypherScript);
  const bus = new DungeonBus();
  const repo = new DungeonRepository(driver, bus);
  const bridge = new AgentBridge(repo, driver, bus);

  const server = Bun.serve({
    port,
    fetch(req, srv) {
      if (srv.upgrade(req)) return;
      return new Response("Dungeon Agent WS Server", { status: 200 });
    },
    websocket: {
      open(ws) {
        // @ts-ignore Bun websocket subscribe API
        ws.subscribe("dungeon-events");
      },
      async message(ws, message) {
        const reply = await bridge.handleMessage(String(message));
        ws.send(reply);
      },
    },
  });

  bus.addEventListener("state-changed", (ev) => {
    const reason = (ev as CustomEvent<{ reason: string }>).detail.reason;
    server.publish("dungeon-events", JSON.stringify({ type: "EVENT", reason }));
  });

  return server;
}

if (import.meta.main) {
  const getArg = (flag: string) => {
    const idx = Bun.argv.indexOf(flag);
    return idx !== -1 ? Bun.argv[idx + 1] : undefined;
  };

  const server = await startAgentServer({
    port: Number(getArg("--port") ?? 4000),
    seed: getArg("--seed"),
    rooms: Number(getArg("--rooms") ?? 8),
    cypherFile: getArg("--cypher"),
  });

  console.log(`Agent WS Server listening at ws://localhost:${server.port}`);
}
