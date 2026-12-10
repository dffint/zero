import type { DungeonBus } from "../bus";
import type { DungeonRepository, GraphDriver } from "../db/queries";
import { parseDurationMs, parseSolveArgs, ReplSession, solveDungeon } from "../kernel";

export class CypherConsole extends HTMLElement {
  private repo!: DungeonRepository;
  private driver!: GraphDriver;
  private bus!: DungeonBus;
  private onLoadLevel?: (seed: string, rooms: number) => Promise<void>;
  private history: string[] = [];
  private historyIdx = -1;
  private logEl!: HTMLDivElement;
  private session!: ReplSession;
  private activeSolveAbort: AbortController | null = null;
  private defaultStepDelayMs = 150;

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

    this.initSession();
    this.renderShell();

    this.bus.addEventListener("state-changed", (ev: Event) => {
      const detail = (ev as CustomEvent<{ reason: string; summary?: string; actorId?: string }>).detail;
      if (detail?.summary && detail.reason.startsWith("swarm-")) {
        this.appendLog(detail.summary, detail.reason === "swarm-error" ? "error" : "info");
      }
    });
  }

  setDriver(driver: GraphDriver) {
    if (this.activeSolveAbort) {
      this.activeSolveAbort.abort();
      this.activeSolveAbort = null;
    }
    this.driver = driver;
    this.initSession();
  }

  private initSession() {
    const isWs = typeof (this.driver as any).sendEnvelope === "function";
    this.session = new ReplSession({
      mode: isWs ? "remote" : "local",
      getActiveHeroId: () => this.repo.getActiveHeroId(),
      setActiveHeroId: (id) => this.repo.setActiveHero(id),
      driver: this.driver,
      repo: this.repo,
      bus: this.bus,
      sendEnvelope: isWs ? (p) => (this.driver as any).sendEnvelope(p) : undefined,
      onLoadLevel: this.onLoadLevel,
      onSetStepDelay: (delayArg?: string) => {
        if (delayArg) {
          this.defaultStepDelayMs = parseDurationMs(delayArg, this.defaultStepDelayMs);
          const s = (this.defaultStepDelayMs / 1000).toFixed(2).replace(/\.?0+$/, "");
          return `Step delay set to ${this.defaultStepDelayMs}ms (${s}s per turn step).`;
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
          onLog: (msg, kind) => {
            this.bus.emitStateChanged(kind === "error" ? "swarm-error" : "swarm-step", {
              summary: msg,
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
  }

  async runScript(cypher: string) {
    if (typeof (this.driver as any).runScript === "function") {
      await (this.driver as any).runScript(cypher);
    } else {
      const stmts = cypher
        .split(/;\s*[\r\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("//"));
      for (const stmt of stmts) {
        await this.driver.query(stmt);
      }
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

  private async executeInput(raw: string) {
    try {
      const res = await this.session.execute(raw);
      if (res.output) {
        this.appendLog(res.output, "info");
      }
      if (res.error) {
        this.appendLog(res.error, "error");
      }
      if (res.type === "KERNEL_EXPORTED" && typeof navigator !== "undefined" && navigator.clipboard && res.output) {
        try {
          await navigator.clipboard.writeText(res.output);
          this.appendLog("Copied to clipboard.", "info");
        } catch {}
      }
    } catch (err) {
      this.appendLog(err instanceof Error ? err.message : String(err), "error");
    }
  }
}
