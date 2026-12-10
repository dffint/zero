// src/net/dungeon-service.ts
import { readFileSync } from "node:fs";
import { DungeonBus } from "../bus";
import { DungeonRepository } from "../db/queries";
import { RelateWasmDriver } from "../db/relate-driver";
import { generateDungeon, type HeroTemplate } from "../gen/layout";
import { dungeonToCypher } from "../gen/to-cypher";
import { kernelToCypher, KernelService } from "../kernel";
import { AgentBridge } from "./agent-bridge";

export interface DungeonServiceOptions {
  port?: number;
  seed?: string;
  rooms?: number;
  party?: HeroTemplate[];
  cypherFile?: string;
  cypherScript?: string;
  initialPacks?: string[];
}

export type RunningDungeonService = any & {
  server: any;
  port: number;
  driver: RelateWasmDriver;
  repo: DungeonRepository;
  bus: DungeonBus;
  bridge: AgentBridge;
  kernelService: KernelService;
  close: () => void | Promise<void>;
  stop: (closeActive?: boolean) => void;
};

export async function startDungeonService(
  optionsOrPort?: DungeonServiceOptions | number,
  legacySeed?: string
): Promise<RunningDungeonService> {
  const opts: DungeonServiceOptions =
    typeof optionsOrPort === "number"
      ? { port: optionsOrPort, seed: legacySeed }
      : optionsOrPort ?? {};

  const targetPort = opts.port !== undefined ? opts.port : 4000;

  let cypherScript: string;
  let initialLevelId = "floor-01";
  if (opts.cypherScript) {
    cypherScript = `${opts.cypherScript}\n${kernelToCypher()}`;
    initialLevelId = opts.seed ?? "inline-test-floor";
  } else if (opts.cypherFile) {
    const fileCypher = readFileSync(opts.cypherFile, "utf-8");
    cypherScript = `${fileCypher}\n${kernelToCypher()}`;
    const m = opts.cypherFile.match(/([^\/\\]+?)(?:\.cypher)?$/);
    if (m) initialLevelId = m[1]!;
  } else {
    initialLevelId = opts.seed ?? "ws-arena-01";
    const layout = generateDungeon(
      initialLevelId,
      opts.rooms ?? 8,
      opts.party
    );
    cypherScript = `${dungeonToCypher(layout)}\n${kernelToCypher()}`;
  }

  const driver = await RelateWasmDriver.create(cypherScript);
  const bus = new DungeonBus();
  const repo = new DungeonRepository(driver, bus);
  const kernelService = new KernelService(driver, repo, bus);
  const bridge = new AgentBridge(repo, driver, bus, kernelService, initialLevelId);

  const server = Bun.serve({
    port: targetPort,
    fetch(req, srv) {
      if (srv.upgrade(req)) return;
      return new Response("Dungeon Agent WS Microservice", { status: 200 });
    },
    websocket: {
      open(ws) {
        // @ts-ignore
        ws.subscribe("dungeon-events");
      },
      async message(ws, message) {
        const reply = await bridge.handleMessage(String(message));
        ws.send(reply);
      },
    },
  });

  bus.addEventListener("state-changed", (ev) => {
    const detail = (ev as CustomEvent<{ reason: string; actorId?: string; summary?: string }>).detail;
    server.publish(
      "dungeon-events",
      JSON.stringify({
        type: "EVENT",
        reason: detail?.reason ?? "state-changed",
        actorId: detail?.actorId,
        summary: detail?.summary,
      })
    );
  });

  const origStop = server.stop.bind(server);

  return Object.assign(server, {
    server,
    driver,
    repo,
    bus,
    bridge,
    kernelService,
    close: () => origStop(true),
    stop: (closeActive?: boolean) => origStop(closeActive),
  });
}
