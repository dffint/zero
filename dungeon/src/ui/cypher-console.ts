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
  }

  setDriver(driver: GraphDriver) {
    this.driver = driver;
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
          RETURN m.mode AS mode, m.commandType AS commandType, m.cypher AS cypher,
                 collect({ pos: r.pos, name: a.name }) AS args
          `,
          { verb }
        );

        const row = astRows[0];
        if (!row) {
          this.appendLog(`Unknown macro '${verb}'. Type ':help' or define via CREATE (:Macro ...).`, "error");
          return;
        }

        const ast: MacroAst = Array.isArray(row)
          ? { mode: row[0], commandType: row[1], cypher: row[2], args: row[3] }
          : { mode: row.mode as MacroAst["mode"], commandType: row.commandType as string, cypher: row.cypher as string, args: row.args as MacroAst["args"] };

        const envelope = resolveMacroPayload(ast, tokens, heroId);

        if (envelope.type === "OBSERVE") {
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
