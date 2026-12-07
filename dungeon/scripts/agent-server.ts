// scripts/agent-server.ts
import {
  startDungeonService,
  type DungeonServiceOptions,
  type RunningDungeonService,
} from "../src/net/dungeon-service";

export type AgentServerOptions = DungeonServiceOptions;

export async function startAgentServer(
  optionsOrPort?: AgentServerOptions | number,
  legacySeed?: string
): Promise<RunningDungeonService> {
  return startDungeonService(optionsOrPort, legacySeed);
}

if (import.meta.main) {
  const getArg = (flag: string) => {
    const idx = Bun.argv.indexOf(flag);
    return idx !== -1 ? Bun.argv[idx + 1] : undefined;
  };

  const port = getArg("--port") ? Number(getArg("--port")) : 4000;
  const seed = getArg("--seed");
  const rooms = getArg("--rooms") ? Number(getArg("--rooms")) : 8;
  const cypherFile = getArg("--cypher");

  const service = await startDungeonService({ port, seed, rooms, cypherFile });
  console.log(`Agent WS Microservice listening at ws://localhost:${service.port}`);
}
