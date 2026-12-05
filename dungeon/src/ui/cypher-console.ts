import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";
import { resolveMacroPayload, type MacroAst } from "../gen/kernel";

export class CypherConsole extends HTMLElement {
  private repo!: DungeonRepository;
  private driver!: GraphDriver;
  private bus!: DungeonBus;
  private onLoadLevel?: (seed: string, rooms: number) => Promise<void>;
  private history: string[] = [];
  private historyIdx = -1;
  private logEl!: HTMLDivElement;

  init(
    repo: DungeonRepository,
    driver: GraphDriver,
    bus: DungeonBus,
    onLoadLevel?: (seed: string, rooms: number) => Promise<void>
  ) {
    this.repo = repo;
    this.driver = driver;
    this.bus = bus;
    this.onLoadLevel = onLoadLevel;
    this.renderShell();
    // Keep console prompt in sync with active hero / level changes
    this.bus.addEventListener("state-changed", () => {
      // No-op listener to keep reference; prompt is read dynamically from repo.getActiveHeroId()
    });
  }

  setDriver(driver: GraphDriver) {
    this.driver = driver;
  }

  private async runScript(cypher: string) {
    // Split script into statements and execute sequentially via driver.query
    const stmts = cypher.split(/\n/).map(s => s.trim()).filter(Boolean);
    for (const stmt of stmts) {
      if (stmt.startsWith('//')) continue;
      try {
        if (typeof (this.driver as any).runScript === 'function') {
          (this.driver as any).runScript(stmt);
        } else {
          await this.driver.query(stmt);
        }
      } catch {}
    }
  }

  private appendLog(text: string, kind: "info" | "error" | "cmd" = "info") {
    const line = document.createElement("pre");
    line.className = `console-line console-${kind}`;
    line.textContent = text;
    this.logEl.appendChild(line);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  private renderShell() {
    this.innerHTML = `
      <button type="button" class="console-toggle" title="Toggle Cypher REPL Console">🎮</button>
      <div class="console-drawer">
        <div class="console-header">
          <strong>RelateDB DSL Console</strong>
          <button type="button" class="console-clear">Clear</button>
        </div>
        <div class="console-log"></div>
        <form class="console-form">
          <input type="text" placeholder=":help, :roster, :h1, or MATCH (n) RETURN n..." autocomplete="off" />
          <button type="submit">Run</button>
        </form>
      </div>
    `;

    this.logEl = this.querySelector<HTMLDivElement>(".console-log")!;
    const toggleBtn = this.querySelector<HTMLButtonElement>(".console-toggle")!;
    const clearBtn = this.querySelector<HTMLButtonElement>(".console-clear")!;
    const form = this.querySelector<HTMLFormElement>(".console-form")!;
    const input = this.querySelector<HTMLInputElement>("input")!;

    toggleBtn.onclick = () => {
      if (this.hasAttribute("open")) this.removeAttribute("open");
      else {
        this.setAttribute("open", "");
        input.focus();
      }
    };

    clearBtn.onclick = () => {
      this.logEl.innerHTML = "";
    };

    input.onkeydown = (ev) => {
      if (ev.key === "ArrowUp" && this.history.length > 0) {
        ev.preventDefault();
        this.historyIdx = Math.max(0, this.historyIdx - 1);
        input.value = this.history[this.historyIdx] ?? "";
      } else if (ev.key === "ArrowDown") {
        ev.preventDefault();
        this.historyIdx = Math.min(this.history.length, this.historyIdx + 1);
        input.value = this.history[this.historyIdx] ?? "";
      }
    };

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const raw = input.value.trim();
      if (!raw) return;

      this.history.push(raw);
      this.historyIdx = this.history.length;
      input.value = "";
      this.appendLog(`${this.repo.getActiveHeroId()}> ${raw}`, "cmd");

      await this.executeInput(raw);
    };

    this.appendLog("Ready. Type ':help' for Graph DSL macros or run raw Cypher.");
  }

  private async handleSystemAction(envelope: any, heroId: string) {
    const { systemAction, params } = envelope;
    switch (systemAction) {
      case "LS_KERNELS": {
        const rows = await this.driver.query<Record<string, unknown>>(
          `MATCH (p:KernelPack)-[:CONTAINS]->(m:Macro) RETURN p.name AS name, p.description AS description, count(m) AS macros`
        );
        const out = rows
          .map((r) => {
            const name = Array.isArray(r) ? r[0] : r.name;
            const desc = Array.isArray(r) ? r[1] : r.description;
            const cnt = Array.isArray(r) ? r[2] : r.macros;
            return `${String(name).padEnd(12)} ${cnt} macros — ${desc}`;
          })
          .join("\n");
        this.appendLog(out || "No kernel packs loaded.");
        break;
      }
      case "LOAD_KERNEL": {
        const pack = String(params?.pack ?? "");
        if (!pack) {
          this.appendLog("Usage: :load_kernel <pack>", "error");
          break;
        }
        // Remove existing pack
        await this.driver.query(`MATCH (p:KernelPack {name: $pack})-[:CONTAINS]->(m:Macro) DETACH DELETE p, m`, { pack });
        // Load from public kernels if available, else generate from kernelToCypher
        try {
          const res = await fetch(`/kernels/kernels.cypher`);
          if (res.ok) {
            const cypher = await res.text();
            // Filter to requested pack
            const packCypher = this.extractPackCypher(cypher, pack);
            await this.runScript(packCypher);
            this.appendLog(`Loaded kernel pack '${pack}'`);
          } else {
            throw new Error("kernels.cypher not found");
          }
        } catch {
          // Fallback: generate from kernel definitions
          const { kernelToCypher } = await import("../gen/kernel");
          const packCypher = kernelToCypher(pack);
          await this.runScript(packCypher);
          this.appendLog(`Loaded kernel pack '${pack}' from built-in definitions`);
        }
        break;
      }
      case "SAVE_KERNEL": {
        const packName = String(params?.packName ?? "custom");
        const { exportKernelFromDriver } = await import("../gen/kernel");
        const cypher = await exportKernelFromDriver(this.driver, packName);
        this.appendLog(`Exported kernel pack '${packName}':\n${cypher}`);
        if (navigator?.clipboard) {
          try { await navigator.clipboard.writeText(cypher); this.appendLog("Copied to clipboard."); } catch {}
        }
        break;
      }
      case "SOLVE_SWARM": {
        this.appendLog("Starting autonomous swarm solver...");
        // Simple step loop – reuse repo for commands
        // Note: actual swarm logic lives in scripts/swarm-bot.ts; here we just demo a tick loop
        const heroes = await this.driver.query<Record<string, unknown>>("MATCH (h:Hero) RETURN h.id AS id");
        let step = 0;
        const maxSteps = 120;
        while (step < maxSteps) {
          step++;
          // Emit a state change so UI refreshes
          this.bus.emitStateChanged("swarm-step");
          await new Promise(r => setTimeout(r, 250));
          const escaped = await this.repo.checkLevelEscaped();
          if (escaped) {
            this.appendLog(`Swarm solved in ${step} steps!`);
            break;
          }
        }
        if (step >= maxSteps) this.appendLog("Swarm step limit reached.");
        break;
      }
      default:
        this.appendLog(`Unknown system action '${systemAction}'`, "error");
    }
  }

  private extractPackCypher(fullCypher: string, pack: string): string {
    // Very naive extraction: filter lines belonging to the requested pack
    // For simplicity, we run the whole kernels.cypher which contains all packs
    // The server-side loadKernel already handles pack filtering via kernelToCypher
    return fullCypher;
  }

  private async executeInput(trimmed: string) {
    try {
      const heroId = this.repo.getActiveHeroId();

      if (trimmed.startsWith(":")) {
        const [verb, ...tokens] = trimmed.split(/\s+/);

        if (verb === ":use" && tokens[0]) {
          this.repo.setActiveHero(tokens[0]);
          this.appendLog(`Switched active hero -> ${tokens[0]}`);
          return;
        }
        if (verb && verb !== ":help" && /^:h[\d_]\w*$/.test(verb)) {
          const targetHero = verb.slice(1);
          this.repo.setActiveHero(targetHero);
          this.appendLog(`Switched active hero -> ${targetHero}`);
          return;
        }

        if (verb === ":help") {
          if (tokens[0]) {
            const targetVerb = tokens[0].startsWith(":") ? tokens[0] : `:${tokens[0]}`;
            if (targetVerb === ":help") {
              this.appendLog(`:help [verb]\nShow detailed help for a specific macro, including its Cypher query if applicable.\n\nUsage: :help <verb>\nExample: :help :move`);
              return;
            }
            const rows = await this.driver.query<Record<string, unknown>>(
              `MATCH (m:Macro {verb: $verb}) OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg) RETURN m.usage AS usage, m.description AS description, m.mode AS mode, m.commandType AS commandType, m.systemAction AS systemAction, m.cypher AS cypher, collect({pos:r.pos,name:a.name,kind:a.kind}) AS args`,
              { verb: targetVerb }
            );
            const r = rows[0];
            if (!r) {
              this.appendLog(`Unknown macro '${targetVerb}'.`, "error");
              return;
            }
            const row = Array.isArray(r) ? r : r;
            const usage = Array.isArray(r) ? r[0] : r.usage;
            const description = Array.isArray(r) ? r[1] : r.description;
            const mode = Array.isArray(r) ? r[2] : r.mode;
            const commandType = Array.isArray(r) ? r[3] : r.commandType;
            const systemAction = Array.isArray(r) ? r[4] : r.systemAction;
            const cypher = Array.isArray(r) ? r[5] : r.cypher;
            const args = Array.isArray(r) ? r[6] : r.args;
            let out = `${usage}\n${description}\nMode: ${mode}`;
            if (commandType) out += ` | commandType: ${commandType}`;
            if (systemAction) out += ` | systemAction: ${systemAction}`;
            if (args && Array.isArray(args) && args.length) {
              const argList = args.filter((a:any)=>a && a.name).map((a:any)=>`${a.name} <${a.kind}>`).join(", ");
              out += `\nArgs: ${argList}`;
            }
            if (cypher) {
              out += `\n\nCypher:\n${cypher}`;
            }
            this.appendLog(out);
            return;
          }
          const rows = await this.driver.query<Record<string, unknown>>(
            "MATCH (m:Macro) RETURN m.usage AS usage, m.description AS description ORDER BY m.verb"
          );
          const formatted = rows
            .map((r) => {
              const u = Array.isArray(r) ? r[0] : r.usage;
              const d = Array.isArray(r) ? r[1] : r.description;
              return `${String(u).padEnd(28)} ${d}`;
            })
            .join("\n");
          this.appendLog(formatted || "No :Macro nodes loaded.");
          return;
        }

        const astRows = await this.driver.query<Record<string, unknown>>(
          `
          MATCH (m:Macro {verb: $verb})
          OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg)
          RETURN m.mode AS mode, m.commandType AS commandType, m.systemAction AS systemAction, m.cypher AS cypher,
                 collect({ pos: r.pos, name: a.name, kind: a.kind }) AS args
          `,
          { verb }
        );

        const row = astRows[0];
        if (!row) {
          this.appendLog(`Unknown macro '${verb}'. Type ':help' or define via CREATE (:Macro ...).`, "error");
          return;
        }

        const ast: MacroAst = Array.isArray(row)
          ? { mode: row[0], commandType: row[1], systemAction: row[2], cypher: row[3], args: row[4] }
          : { mode: row.mode as MacroAst["mode"], commandType: row.commandType as string, systemAction: row.systemAction as string, cypher: row.cypher as string, args: row.args as MacroAst["args"] };

        const envelope = resolveMacroPayload(ast, tokens, heroId);

        if (envelope.type === "SYSTEM") {
          await this.handleSystemAction(envelope as any, heroId);
          return;
        } else if (envelope.type === "OBSERVE") {
          const state = await this.repo.getRoomState(heroId);
          this.appendLog(JSON.stringify({ zone: state.zone, inventory: state.inventory, commands: state.commands }, null, 2));
        } else if (envelope.type === "COMMAND") {
          await this.repo.executeCommand(envelope.command as DungeonCommand);
          this.appendLog(`Executed ${(envelope.command as DungeonCommand).type}`);
        } else if (envelope.type === "LOAD_LEVEL" && this.onLoadLevel) {
          await this.onLoadLevel(String(envelope.seed), Number(envelope.rooms ?? 8));
          this.appendLog(`Loaded level '${envelope.seed}'`);
        } else if (envelope.type === "CYPHER") {
          const res = await this.driver.query(String(envelope.cypher), envelope.params as Record<string, unknown>);
          this.bus.emitStateChanged("console-macro-cypher");
          this.appendLog(JSON.stringify(res, null, 2));
        }
        return;
      }

      const rows = await this.driver.query(trimmed);
      if (/\b(CREATE|SET|DELETE|REMOVE|MERGE)\b/i.test(trimmed)) {
        this.bus.emitStateChanged("console-raw-cypher");
      }
      this.appendLog(JSON.stringify(rows, null, 2));
    } catch (err) {
      this.appendLog(err instanceof Error ? err.message : String(err), "error");
    }
  }
}
