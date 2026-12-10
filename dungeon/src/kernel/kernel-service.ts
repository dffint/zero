// src/kernel/kernel-service.ts
import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";
import { resolveMacroPayload } from "./evaluator";
import { getBuiltinPackCypher } from "./packs";
import { exportKernelFromDriver } from "./serializer";
import type {
  KernelExecutionContext,
  KernelExecutionResult,
  MacroArgDefinition,
  MacroDefinition,
  MacroMode,
} from "./types";

export class KernelService {
  private cache: Map<string, MacroDefinition> | null = null;

  constructor(
    private driver: GraphDriver,
    private repo?: DungeonRepository,
    private bus?: DungeonBus
  ) {}

  setDriver(driver: GraphDriver, repo?: DungeonRepository): void {
    this.driver = driver;
    if (repo) this.repo = repo;
    this.invalidateCache();
  }

  invalidateCache(): void {
    this.cache = null;
  }

  async refreshCache(): Promise<Map<string, MacroDefinition>> {
    const rows = await this.driver.query<Record<string, unknown>>(`
      MATCH (m:Macro)
      OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg)
      OPTIONAL MATCH (p:KernelPack)-[:CONTAINS]->(m)
      RETURN m.verb AS verb, m.usage AS usage, m.description AS description,
             m.mode AS mode, m.commandType AS commandType, m.systemAction AS systemAction,
             m.cypher AS cypher, p.name AS packName,
             collect({ pos: r.pos, name: a.name, kind: a.kind }) AS args
      ORDER BY m.verb
    `);

    const newCache = new Map<string, MacroDefinition>();
    for (const r of rows) {
      const verb = String(Array.isArray(r) ? r[0] : r.verb ?? "");
      if (!verb) continue;

      const rawArgs = (Array.isArray(r) ? r[8] : r.args) as Array<{
        pos: number;
        name: string;
        kind?: string;
      }>;
      const sortedArgs: MacroArgDefinition[] = (rawArgs ?? [])
        .filter((a) => a && a.name != null)
        .sort((a, b) => Number(a.pos) - Number(b.pos));

      const def: MacroDefinition = {
        verb,
        usage: String(Array.isArray(r) ? r[1] : r.usage ?? verb),
        description: String(Array.isArray(r) ? r[2] : r.description ?? ""),
        mode: (Array.isArray(r) ? r[3] : r.mode ?? "CYPHER") as MacroMode,
        commandType: (Array.isArray(r) ? r[4] : r.commandType) as string | null,
        systemAction: (Array.isArray(r) ? r[5] : r.systemAction) as string | null,
        cypher: (Array.isArray(r) ? r[6] : r.cypher) as string | null,
        packName: (Array.isArray(r) ? r[7] : r.packName) as string | undefined,
        args: sortedArgs,
      };

      newCache.set(verb, def);
    }

    this.cache = newCache;
    return newCache;
  }

  async getMacro(verb: string): Promise<MacroDefinition | null> {
    if (!this.cache) {
      await this.refreshCache();
    }
    return this.cache?.get(verb) ?? null;
  }

  async getAllMacros(): Promise<MacroDefinition[]> {
    if (!this.cache) {
      await this.refreshCache();
    }
    return Array.from(this.cache?.values() ?? []);
  }

  async runScript(script: string): Promise<void> {
    if (typeof (this.driver as any).runScript === "function") {
      (this.driver as any).runScript(script);
    } else {
      // Split into clean statements (accounting for semicolons at end of lines)
      const stmts = script
        .split(/;\s*[\r\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("//"));

      for (const stmt of stmts) {
        await this.driver.query(stmt);
      }
    }
    this.invalidateCache();
  }

  async listPacks(): Promise<Array<{ name: string; description: string; macroCount: number }>> {
    const rows = await this.driver.query<Record<string, unknown>>(`
      MATCH (p:KernelPack)-[:CONTAINS]->(m:Macro)
      RETURN p.name AS name, p.description AS description, count(m) AS macroCount
      ORDER BY p.name
    `);

    return rows.map((r) => ({
      name: String(Array.isArray(r) ? r[0] : r.name),
      description: String(Array.isArray(r) ? r[1] : r.description),
      macroCount: Number(Array.isArray(r) ? r[2] : r.macroCount),
    }));
  }

  async loadPack(packName: string, cypherOverride?: string): Promise<void> {
    const cypher = cypherOverride ?? getBuiltinPackCypher(packName);
    if (!cypher) {
      throw new Error(`Unknown kernel pack '${packName}'`);
    }
    await this.runScript(cypher);
  }

  async exportPack(packName = "custom"): Promise<string> {
    return exportKernelFromDriver(this.driver, packName);
  }

  async getHelp(targetVerb?: string): Promise<string> {
    if (targetVerb) {
      const verb = targetVerb.startsWith(":") ? targetVerb : `:${targetVerb}`;
      const m = await this.getMacro(verb);
      if (!m) return `Unknown macro '${verb}'.`;

      let out = `${m.usage}\n${m.description}\nMode: ${m.mode}`;
      if (m.commandType) out += ` | commandType: ${m.commandType}`;
      if (m.systemAction) out += ` | systemAction: ${m.systemAction}`;
      if (m.args && m.args.length > 0) {
        const argList = m.args.map((a) => `${a.name} <${a.kind ?? "string"}>`).join(", ");
        out += `\nArgs: ${argList}`;
      }
      if (m.cypher) {
        out += `\n\nCypher:\n${m.cypher}`;
      }
      return out;
    }

    const all = await this.getAllMacros();
    if (all.length === 0) return "No :Macro nodes loaded.";

    return all
      .map((m) => `${m.usage.padEnd(28)} ${m.description}`)
      .join("\n");
  }

  async execute(
    input: string,
    context: KernelExecutionContext
  ): Promise<KernelExecutionResult> {
    const trimmed = input.trim();
    if (!trimmed.startsWith(":")) {
      // Raw Cypher execution
      try {
        const rows = await this.driver.query(trimmed);
        if (/\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE)\b/i.test(trimmed)) {
          const bus = context.bus ?? this.bus;
          bus?.emitStateChanged("raw-cypher-mutation");
          this.invalidateCache();
        }
        return { ok: true, type: "CYPHER_RESULT", data: rows, output: JSON.stringify(rows, null, 2) };
      } catch (err) {
        return { ok: false, type: "ERROR", error: err instanceof Error ? err.message : String(err) };
      }
    }

    const [verb, ...tokens] = trimmed.split(/\s+/);
    if (!verb) {
      return { ok: false, type: "ERROR", error: "Empty command" };
    }

    if (verb === ":help") {
      const helpText = await this.getHelp(tokens[0]);
      return { ok: true, type: "HELP", output: helpText };
    }

    const macro = await this.getMacro(verb);
    if (!macro) {
      return {
        ok: false,
        type: "ERROR",
        error: `Unknown macro '${verb}'. Type ':help' or define via CREATE (:Macro ...).`,
      };
    }

    const actorId = context.actorId;
    const envelope = resolveMacroPayload(macro, tokens, actorId);

    switch (envelope.type) {
      case "SYSTEM": {
        return this.handleSystemAction(envelope, context);
      }
      case "OBSERVE": {
        if (!this.repo) {
          return { ok: false, type: "ERROR", error: "DungeonRepository not attached to KernelService" };
        }
        const state = await this.repo.getRoomState(actorId);
        const data = { zone: state.zone, inventory: state.inventory, commands: state.commands };
        return { ok: true, type: "STATE", data, output: JSON.stringify(data, null, 2) };
      }
      case "COMMAND": {
        if (!this.repo) {
          return { ok: false, type: "ERROR", error: "DungeonRepository not attached to KernelService" };
        }
        const cmd = envelope.command as DungeonCommand;
        await this.repo.executeCommand(cmd);
        return { ok: true, type: "COMMAND_EXECUTED", data: cmd, output: `Executed ${cmd.type}: ${cmd.label}` };
      }
      case "LOAD_LEVEL": {
        const seed = String(envelope.seed ?? `seed-${Date.now()}`);
        const rooms = Number(envelope.rooms ?? 8);
        if (context.onLoadLevel) {
          await context.onLoadLevel(seed, rooms);
        }
        return { ok: true, type: "LEVEL_LOADED", data: { seed, rooms }, output: `Loaded level '${seed}' (${rooms} rooms)` };
      }
      case "CYPHER":
      default: {
        try {
          const cypher = String(envelope.cypher ?? "");
          const params = envelope.params as Record<string, unknown>;
          const rows = await this.driver.query(cypher, params);
          if (/\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE)\b/i.test(cypher)) {
            const bus = context.bus ?? this.bus;
            bus?.emitStateChanged("macro-cypher-mutation");
            this.invalidateCache();
          }
          return { ok: true, type: "CYPHER_RESULT", data: rows, output: JSON.stringify(rows, null, 2) };
        } catch (err) {
          return { ok: false, type: "ERROR", error: err instanceof Error ? err.message : String(err) };
        }
      }
    }
  }

  private async handleSystemAction(
    envelope: Record<string, unknown>,
    context: KernelExecutionContext
  ): Promise<KernelExecutionResult> {
    const action = envelope.systemAction as string;
    const params = (envelope.params as Record<string, unknown>) ?? {};

    switch (action) {
      case "LS_KERNELS": {
        const packs = await this.listPacks();
        const formatted = packs
          .map((p) => `${p.name.padEnd(12)} ${p.macroCount} macros — ${p.description}`)
          .join("\n");
        return { ok: true, type: "LS_KERNELS", data: packs, output: formatted || "No kernel packs loaded." };
      }
      case "LOAD_KERNEL": {
        const packName = String(params.pack ?? "");
        if (!packName) {
          return { ok: false, type: "ERROR", error: "Usage: :load_kernel <pack>" };
        }
        await this.loadPack(packName);
        return { ok: true, type: "KERNEL_LOADED", output: `Loaded kernel pack '${packName}'` };
      }
      case "SAVE_KERNEL": {
        const packName = String(params.packName ?? "custom");
        const exported = await this.exportPack(packName);
        let saveInfo = "";
        if (typeof Bun !== "undefined") {
          try {
            const { savePackToDisk } = await import("./persistence");
            const res = await savePackToDisk(packName, exported, { compileRl: true });
            saveInfo = `\nSaved to ${res.filePath}${res.compiled ? ` and compiled to ${res.compiledRl}` : ""}`;
          } catch {}
        }
        return {
          ok: true,
          type: "KERNEL_EXPORTED",
          data: { packName, cypher: exported },
          output: exported + saveInfo,
        };
      }
      case "SOLVE_SWARM": {
        const actionArg = typeof params.rawArgs === "string"
          ? params.rawArgs
          : (typeof params.arg === "string" ? params.arg : (typeof params.action === "string" ? params.action : undefined));
        if (context.onSolveSwarm) {
          const out = await context.onSolveSwarm(actionArg);
          return { ok: true, type: "SWARM_SOLVED", output: typeof out === "string" ? out : "Swarm solver executed." };
        }
        return { ok: true, type: "SWARM_REQUESTED", output: "Autonomous swarm solver requested." };
      }
      case "SET_STEP_DELAY": {
        const delayArg = typeof params.rawArgs === "string"
          ? params.rawArgs
          : (typeof params.arg === "string" ? params.arg : undefined);
        if (context.onSetStepDelay) {
          const out = await context.onSetStepDelay(delayArg);
          return { ok: true, type: "STEP_DELAY_SET", output: typeof out === "string" ? out : "Step delay updated." };
        }
        return { ok: true, type: "STEP_DELAY_SET", output: "Step delay handler not configured." };
      }
      default:
        return { ok: false, type: "ERROR", error: `Unknown system action '${action}'` };
    }
  }
}
