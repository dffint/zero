import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";
import { RelateWasmDriver } from "../db/relate-driver";
import { generateDungeon } from "../gen/layout";
import { dungeonToCypher } from "../gen/to-cypher";
import { kernelToCypher, KernelService, solveDungeon, parseDurationMs, parseSolveArgs } from "../kernel";

export type AgentIncomingMessage =
  | { type: "OBSERVE"; heroId: string; reqId?: string }
  | { type: "COMMAND"; command: DungeonCommand; reqId?: string }
  | { type: "CYPHER"; cypher: string; params?: Record<string, unknown>; reqId?: string }
  | { type: "EXEC"; input: string; actorId?: string; reqId?: string }
  | { type: "RUN_SCRIPT"; script: string; reqId?: string }
  | { type: "LOAD_LEVEL"; levelId?: string; seed?: string; rooms?: number; cypher?: string; reqId?: string }
  | { type: "GET_LEVEL"; reqId?: string };

export class AgentBridge {
  private queue: Promise<void> = Promise.resolve();
  private kernelService: KernelService;
  private activeSolveAbort: AbortController | null = null;
  private defaultStepDelayMs = 150;
  private currentLevelId = "floor-01";

  constructor(
    private repo: DungeonRepository,
    private driver: GraphDriver,
    private bus: DungeonBus,
    kernelService?: KernelService,
    initialLevelId = "floor-01"
  ) {
    this.currentLevelId = initialLevelId;
    this.kernelService = kernelService ?? new KernelService(this.driver, this.repo, this.bus);
  }

  getCurrentLevelId(): string {
    return this.currentLevelId;
  }

  getKernelService(): KernelService {
    return this.kernelService;
  }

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
        case "EXEC": {
          const actorId = msg.actorId ?? this.repo.getActiveHeroId();
          const res = await this.kernelService.execute(msg.input, {
            actorId,
            role: "dm",
            onLoadLevel: async (seed, rooms) => {
              await this.processMessage(JSON.stringify({ type: "LOAD_LEVEL", seed, rooms }));
            },
            onSetStepDelay: (delayArg?: string) => {
              if (delayArg) {
                this.defaultStepDelayMs = parseDurationMs(delayArg, this.defaultStepDelayMs);
                const s = (this.defaultStepDelayMs / 1000).toFixed(2).replace(/\.?0+$/, "");
                const out = `Step delay set to ${this.defaultStepDelayMs}ms (${s}s per turn step).`;
                this.bus.emitStateChanged("swarm-step", { summary: out });
                return out;
              }
              const s = (this.defaultStepDelayMs / 1000).toFixed(2).replace(/\.?0+$/, "");
              return `Current step delay: ${this.defaultStepDelayMs}ms (${s}s per turn step).`;
            },
            onSolveSwarm: async (rawArg?: string) => {
              const opts = parseSolveArgs(rawArg, this.defaultStepDelayMs);

              if (opts.action === "stop") {
                if (this.activeSolveAbort) {
                  this.activeSolveAbort.abort();
                  this.activeSolveAbort = null;
                  this.bus.emitStateChanged("swarm-stopped", { summary: "Autonomous swarm solver stopped." });
                  return "Autonomous swarm solver stopped.";
                }
                return "No active swarm solver running.";
              }

              if (this.activeSolveAbort) {
                this.activeSolveAbort.abort();
                this.activeSolveAbort = null;
              }

              const controller = new AbortController();
              this.activeSolveAbort = controller;

              const solvePromise = solveDungeon(this.repo, this.driver, this.bus, {
                signal: controller.signal,
                stepDelayMs: opts.stepDelayMs,
                showCypher: opts.showCypher,
                expandCypher: opts.expandCypher,
                onLog: (logMsg, kind) => {
                  this.bus.emitStateChanged(kind === "error" ? "swarm-error" : "swarm-step", {
                    summary: logMsg,
                  });
                },
              }).finally(() => {
                if (this.activeSolveAbort === controller) {
                  this.activeSolveAbort = null;
                }
              });

              if (opts.sync) {
                const outcome = await solvePromise;
                return outcome.escaped
                  ? `Swarm solver finished: All heroes escaped in ${outcome.rounds} rounds (${outcome.totalSteps} steps).`
                  : `Swarm solver finished with status: escaped=${outcome.escaped}, steps=${outcome.totalSteps}`;
              }

              const modeTag = opts.expandCypher
                ? " [Mode: Cypher AST Expansion]"
                : opts.showCypher
                ? " [Mode: In-Graph Macro Telemetry]"
                : "";
              const s = (opts.stepDelayMs / 1000).toFixed(2).replace(/\.?0+$/, "");
              return `Autonomous swarm solver started [Step delay: ${opts.stepDelayMs}ms (${s}s)]${modeTag}. Type ':solve stop' to halt.`;
            },
          });

          // Fetch state snapshot if it was a state-altering command
          let roomSnapshot;
          if (res.type === "COMMAND_EXECUTED" || res.type === "STATE") {
            roomSnapshot = await this.repo.getRoomState(actorId);
          }

          return JSON.stringify({
            type: "EXEC_RESULT",
            ok: res.ok,
            resultType: res.type,
            output: res.output,
            data: res.data,
            error: res.error,
            room: roomSnapshot,
            heroId: actorId,
            ...(msg.reqId ? { reqId: msg.reqId } : {}),
          });
        }

        case "RUN_SCRIPT": {
          await this.kernelService.runScript(msg.script);
          return JSON.stringify({
            type: "SCRIPT_EXECUTED",
            ok: true,
            ...(msg.reqId ? { reqId: msg.reqId } : {}),
          });
        }

        case "LOAD_LEVEL": {
          if (this.activeSolveAbort) {
            this.activeSolveAbort.abort();
            this.activeSolveAbort = null;
          }
          const levelId = msg.levelId ?? msg.seed ?? "ws-arena-01";
          this.currentLevelId = levelId;
          const script = msg.cypher ?? dungeonToCypher(generateDungeon(levelId, msg.rooms ?? 8));
          const newDriver = await RelateWasmDriver.create(script);
          newDriver.runScript(kernelToCypher());
          // Query first hero before switching driver so setDriver gets a valid initial hero
          const heroRows = await newDriver.query<Record<string, unknown>>("MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id LIMIT 1");
          const firstRow = heroRows[0];
          const firstHeroId = firstRow ? String(Array.isArray(firstRow) ? firstRow[0] : firstRow.id) : "h0";
          this.repo.setDriver(newDriver, firstHeroId);
          this.driver = newDriver;
          this.kernelService.setDriver(newDriver, this.repo);
          const roster = await this.repo.getTeamRoster();
          this.bus.emitStateChanged("level-loaded", { summary: `Level loaded: ${levelId}` });
          return JSON.stringify({ type: "LEVEL_LOADED", levelId: this.currentLevelId, roster, ...(msg.reqId ? { reqId: msg.reqId } : {}) });
        }

        case "GET_LEVEL": {
          return JSON.stringify({
            type: "LEVEL_INFO",
            levelId: this.currentLevelId,
            ...(msg.reqId ? { reqId: msg.reqId } : {}),
          });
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
            levelId: this.currentLevelId,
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
          if (/\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE)\b/i.test(trimmed)) {
            this.bus.emitStateChanged("agent-raw-cypher");
            this.kernelService.invalidateCache();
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
