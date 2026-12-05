import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";
import { RelateWasmDriver } from "../db/relate-driver";
import { generateDungeon } from "../gen/layout";
import { dungeonToCypher } from "../gen/to-cypher";
import { kernelToCypher } from "../gen/kernel";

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
    let msg: AgentIncomingMessage | undefined;
    try {
      msg = JSON.parse(raw) as AgentIncomingMessage;

      switch (msg.type) {
        case "LOAD_LEVEL": {
          const script = msg.cypher ?? dungeonToCypher(generateDungeon(msg.seed ?? "ws-arena-01", msg.rooms ?? 8));
          const newDriver = await RelateWasmDriver.create(script);
          newDriver.runScript(kernelToCypher("core"));
          // Query first hero before switching driver so setDriver gets a valid initial hero
          const heroRows = await newDriver.query<Record<string, unknown>>("MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id LIMIT 1");
          const firstRow = heroRows[0];
          const firstHeroId = firstRow ? String(Array.isArray(firstRow) ? firstRow[0] : firstRow.id) : "h0";
          (this.repo as any).setDriver(newDriver, firstHeroId);
          (this as any).driver = newDriver;
          const roster = await this.repo.getTeamRoster();
          this.bus.emitStateChanged("level-loaded");
          return JSON.stringify({ type: "LEVEL_LOADED", roster, ...(msg.reqId ? { reqId: msg.reqId } : {}) });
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
            ...(msg.reqId ? { reqId: msg.reqId } : {}),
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
            ...(msg.reqId ? { reqId: msg.reqId } : {}),
          });
        }

        case "CYPHER": {
          const rows = await this.driver.query(msg.cypher, msg.params);
          const trimmed = (msg.cypher ?? "").trim();
          if (/^(CREATE|MERGE|DELETE|DETACH|SET|REMOVE)\b/i.test(trimmed)) {
            this.bus.emitStateChanged("agent-raw-cypher");
          }
          return JSON.stringify({ type: "CYPHER_RESULT", rows, ...(msg.reqId ? { reqId: msg.reqId } : {}) });
        }

        default:
          return JSON.stringify({ type: "ERROR", message: "Unknown message type", ...(msg.reqId ? { reqId: msg.reqId } : {}) });
      }
    } catch (err) {
      return JSON.stringify({
        type: "ERROR",
        message: err instanceof Error ? err.message : String(err),
        ...(msg?.reqId ? { reqId: msg.reqId } : {}),
      });
    }
  }
}
