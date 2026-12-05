import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";
import { RelateWasmDriver } from "../db/relate-driver";
import { generateDungeon } from "../gen/layout";
import { dungeonToCypher } from "../gen/to-cypher";

export type AgentIncomingMessage =
  | { type: "OBSERVE"; heroId: string; reqId?: string }
  | { type: "COMMAND"; command: DungeonCommand; reqId?: string }
  | { type: "CYPHER"; cypher: string; params?: Record<string, unknown>; reqId?: string }
  | { type: "LOAD_LEVEL"; seed?: string; rooms?: number; cypher?: string; reqId?: string };

export class AgentBridge {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private repo: DungeonRepository,
    private driver: GraphDriver,
    private bus: DungeonBus
  ) {}

  handleMessage(raw: string): Promise<string> {
    const task = this.queue.then(() => this.processMessage(raw));
    this.queue = task.then(() => {}, () => {});
    return task;
  }

  private async processMessage(raw: string): Promise<string> {
    try {
      const msg = JSON.parse(raw) as AgentIncomingMessage;
      const reqId = (msg as any).reqId;

      switch (msg.type) {
        case "LOAD_LEVEL": {
          const cypherScript = msg.cypher ?? dungeonToCypher(generateDungeon(msg.seed ?? "ws-arena-01", msg.rooms ?? 8));
          const newDriver = await RelateWasmDriver.create(cypherScript);
          // Update repository driver in-place
          (this.repo as any).setDriver(newDriver);
          // Also update the bridge's driver reference for CYPHER queries
          (this as any).driver = newDriver;
          const roster = await this.repo.getTeamRoster();
          this.bus.emitStateChanged("level-loaded");
          return JSON.stringify({ type: "LEVEL_LOADED", roster, ...(reqId ? { reqId } : {}) });
        }

        case "OBSERVE": {
          const [room, roster, escaped] = await Promise.all([
            this.repo.getRoomState(msg.heroId),
            this.repo.getTeamRoster(),
            this.repo.checkLevelEscaped(),
          ]);
          return JSON.stringify({
            type: "STATE",
            heroId: msg.heroId,
            room,
            roster,
            escaped,
            ...(reqId ? { reqId } : {}),
          });
        }

        case "COMMAND": {
          await this.repo.executeCommand(msg.command);
          const [room, roster, escaped] = await Promise.all([
            this.repo.getRoomState(msg.command.actorId),
            this.repo.getTeamRoster(),
            this.repo.checkLevelEscaped(),
          ]);
          return JSON.stringify({
            type: "STATE",
            heroId: msg.command.actorId,
            room,
            roster,
            escaped,
            ...(reqId ? { reqId } : {}),
          });
        }

        case "CYPHER": {
          const rows = await this.driver.query(msg.cypher, msg.params);
          // Notify listeners in case the raw Cypher mutated the graph
          this.bus.emitStateChanged("agent-raw-cypher");
          return JSON.stringify({ type: "CYPHER_RESULT", rows, ...(reqId ? { reqId } : {}) });
        }

        default:
          return JSON.stringify({ type: "ERROR", message: "Unknown message type", ...(reqId ? { reqId } : {}) });
      }
    } catch (err) {
      return JSON.stringify({
        type: "ERROR",
        message: err instanceof Error ? err.message : String(err),
        ...(reqId ? { reqId } : {}),
      });
    }
  }
}
