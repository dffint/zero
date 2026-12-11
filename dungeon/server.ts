// server.ts
import { existsSync, readFileSync } from "node:fs";
import homepage from "./index.html";
import { DungeonBus } from "./src/bus";
import { DungeonRepository } from "./src/db/queries";
import { RelateWasmDriver } from "./src/db/relate-driver";
import { generateDungeon } from "./src/gen/layout";
import { dungeonToCypher } from "./src/gen/to-cypher";
import { kernelToCypher, KernelService } from "./src/kernel";
import { AgentBridge } from "./src/net/agent-bridge";
import { buildKernelBundle } from "./scripts/build-dungeons";

function getArg(names: string[]): string | undefined {
  for (let i = 0; i < Bun.argv.length; i++) {
    const arg = Bun.argv[i];
    for (const name of names) {
      if (arg === name && i + 1 < Bun.argv.length) return Bun.argv[i + 1];
      if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
    }
  }
  return undefined;
}

const wsEnabled = Bun.argv.includes("--ws") || Bun.env.WS_MODE === "1";
const cypherFileArg = getArg(["--cypher", "--file", "-c", "-f"]) ?? Bun.env.CYPHER_FILE;
const seedArg = getArg(["--seed", "-s"]) ?? Bun.env.SEED ?? "floor-01";
const roomsArg = Number(getArg(["--rooms", "-r"]) ?? Bun.env.ROOMS ?? 6);
const portArg = Number(getArg(["--port", "-p"]) ?? Bun.env.PORT ?? 3000);

let bridge: AgentBridge | null = null;
let serverBus: DungeonBus | null = null;
let kernelService: KernelService | null = null;

if (wsEnabled) {
  let initialCypher: string;
  let initialLevelId = seedArg;
  if (cypherFileArg && existsSync(cypherFileArg)) {
    const fileCypher = readFileSync(cypherFileArg, "utf-8");
    initialCypher = `${fileCypher}\n${kernelToCypher()}`;
    const m = cypherFileArg.match(/([^\/\\]+?)(?:\.cypher)?$/);
    if (m) initialLevelId = m[1]!;
  } else {
    initialCypher = `${dungeonToCypher(generateDungeon(seedArg, roomsArg))}\n${kernelToCypher()}`;
  }
  const driver = await RelateWasmDriver.create(initialCypher);
  serverBus = new DungeonBus();
  const repo = new DungeonRepository(driver, serverBus);
  kernelService = new KernelService(driver, repo, serverBus);
  bridge = new AgentBridge(repo, driver, serverBus, kernelService, initialLevelId);
}

// Ensure kernels bundle is up to date on server start
await buildKernelBundle("./src/kernel/packs", "./public/kernels", false);

const server = Bun.serve({
  port: portArg,
  routes: {
    "/": homepage,
    "/api/config": () => Response.json({ wsEnabled }),
  },
  async fetch(req, srv) {
    const url = new URL(req.url);

    // Upgrade WebSocket connections when --ws flag is enabled
    if (wsEnabled && url.pathname === "/ws") {
      if (srv.upgrade(req)) return;
      return new Response("WebSocket upgrade failed", { status: 400 });
    }

    if (url.pathname.startsWith("/assets/")) {
      const assetFile = Bun.file(`.${url.pathname}`);
      if (await assetFile.exists()) {
        const headers = url.pathname.endsWith(".glb")
          ? { "Content-Type": "model/gltf-binary" }
          : undefined;
        return new Response(assetFile, { headers });
      }
    }

    const publicFile = Bun.file(`./public${url.pathname}`);
    if (await publicFile.exists()) {
      return new Response(publicFile);
    }

    return new Response("Not Found", { status: 404 });
  },
  websocket: {
    open(ws) {
      ws.subscribe("dungeon-events");
    },
    async message(ws, message) {
      if (!bridge) return;
      const reply = await bridge.handleMessage(String(message));
      ws.send(reply);
    },
  },
  development: {
    hmr: true,
    console: true,
  },
});

if (serverBus) {
  serverBus.addEventListener("state-changed", (ev) => {
    const detail = (ev as CustomEvent<{ reason: string; actorId?: string; summary?: string }>).detail;
    server.publish(
      "dungeon-events",
      JSON.stringify({
        type: "EVENT",
        reason: detail.reason,
        actorId: detail.actorId,
        summary: detail.summary,
      })
    );
  });
}

console.log(
  `Dungeon server running at ${server.url} (mode: ${wsEnabled ? "authoritative-ws" : "offline-wasm"})`
);
