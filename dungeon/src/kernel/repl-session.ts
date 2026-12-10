// src/kernel/repl-session.ts
import type { DungeonBus } from "../bus";
import type { DungeonRepository, GraphDriver } from "../db/queries";
import { KernelService } from "./kernel-service";
import type { KernelExecutionResult } from "./types";

export interface ReplSessionConfig {
  mode: "remote" | "local";
  getActiveHeroId: () => string;
  setActiveHeroId: (heroId: string) => void;

  // Local execution dependencies:
  driver?: GraphDriver;
  repo?: DungeonRepository;
  bus?: DungeonBus;
  kernelService?: KernelService;

  // Remote execution hook:
  sendEnvelope?: (payload: Record<string, unknown>) => Promise<any>;

  // Optional lifecycle hooks:
  onLoadLevel?: (seed: string, rooms: number) => Promise<void>;
  onSolveSwarm?: (action?: string) => Promise<string | void>;
  onSetStepDelay?: (delayArg?: string) => Promise<string> | string;
}

export interface ReplSessionResult {
  ok: boolean;
  type: string;
  output?: string;
  data?: any;
  error?: string;
  heroSwitched?: string;
}

export class ReplSession {
  private kernelService: KernelService | null = null;

  constructor(private config: ReplSessionConfig) {
    if (config.mode === "local") {
      this.kernelService =
        config.kernelService ??
        (config.driver
          ? new KernelService(config.driver, config.repo, config.bus)
          : null);
    }
  }

  setDriver(driver: GraphDriver, repo?: DungeonRepository): void {
    this.config.driver = driver;
    if (repo) this.config.repo = repo;
    if (this.kernelService) {
      this.kernelService.setDriver(driver, repo);
    } else if (this.config.mode === "local") {
      this.kernelService = new KernelService(driver, repo, this.config.bus);
    }
  }

  getKernelService(): KernelService | null {
    return this.kernelService;
  }

  async execute(rawInput: string): Promise<ReplSessionResult> {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: true, type: "NOOP" };
    }

    const actorId = this.config.getActiveHeroId();

    // 1. Check for hero switching (:use <hero> or shorthand :h0, :h1, etc.)
    if (trimmed.startsWith(":")) {
      const [verb, ...tokens] = trimmed.split(/\s+/);

      if (verb === ":use" && tokens[0]) {
        const target = tokens[0];
        this.config.setActiveHeroId(target);
        return {
          ok: true,
          type: "HERO_SWITCH",
          heroSwitched: target,
          output: `Switched active hero -> ${target}`,
        };
      }

      if (verb && verb !== ":help" && /^:h[\d_]\w*$/.test(verb)) {
        const target = verb.slice(1);
        this.config.setActiveHeroId(target);
        return {
          ok: true,
          type: "HERO_SWITCH",
          heroSwitched: target,
          output: `Switched active hero -> ${target}`,
        };
      }

      // Check if level load hook should intercept :load <seed> <rooms>
      if (verb === ":load" && tokens[0] && this.config.onLoadLevel) {
        const seed = tokens[0];
        const rooms = tokens[1] ? Number(tokens[1]) : 8;
        try {
          await this.config.onLoadLevel(seed, rooms);
          return {
            ok: true,
            type: "LEVEL_LOADED",
            data: { seed, rooms },
            output: `Loaded level '${seed}' (${rooms} rooms)`,
          };
        } catch (err) {
          return {
            ok: false,
            type: "ERROR",
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }
    }

    // 2. Remote Mode execution
    if (this.config.mode === "remote") {
      if (!this.config.sendEnvelope) {
        return {
          ok: false,
          type: "ERROR",
          error: "sendEnvelope hook missing in remote REPL mode",
        };
      }

      try {
        if (trimmed.startsWith(":")) {
          // Macro execution in 1 round-trip
          const res = await this.config.sendEnvelope({
            type: "EXEC",
            input: trimmed,
            actorId,
          });

          if (res.type === "ERROR") {
            return {
              ok: false,
              type: "ERROR",
              error: res.message ?? res.error ?? "Remote error",
            };
          }

          return {
            ok: res.ok ?? true,
            type: res.type ?? "EXEC_RESULT",
            output: res.output,
            data: res.data,
            error: res.error,
          };
        } else {
          // Raw Cypher execution
          const res = await this.config.sendEnvelope({
            type: "CYPHER",
            cypher: trimmed,
          });

          if (res.type === "ERROR") {
            return {
              ok: false,
              type: "ERROR",
              error: res.message ?? "Query error",
            };
          }

          const rows = res.rows ?? [];
          return {
            ok: true,
            type: "CYPHER_RESULT",
            data: rows,
            output: JSON.stringify(rows, null, 2),
          };
        }
      } catch (err) {
        return {
          ok: false,
          type: "ERROR",
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    // 3. Local Mode execution
    if (!this.kernelService) {
      return {
        ok: false,
        type: "ERROR",
        error: "KernelService not initialized for local REPL session",
      };
    }

    const execResult = await this.kernelService.execute(trimmed, {
      driver: this.config.driver!,
      repo: this.config.repo,
      bus: this.config.bus,
      actorId,
      onLoadLevel: this.config.onLoadLevel,
      onSolveSwarm: this.config.onSolveSwarm,
      onSetStepDelay: this.config.onSetStepDelay,
    });

    return {
      ok: execResult.ok,
      type: execResult.type,
      output: execResult.output,
      data: execResult.data,
      error: execResult.error,
    };
  }
}
