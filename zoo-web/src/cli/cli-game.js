// src/cli/cli-game.js
import { RelateWasmClient } from "../db/relate-wasm-client.js";
import { HeistSession } from "../core/heist-session.js";
import { parseCommand } from "./macro-parser.js";
import {
  c,
  renderSquadHud,
  renderCypherCard,
  renderTable,
  renderZeroDayBanner,
  renderVictoryBanner,
  renderHelp,
  renderMap
} from "./ascii-renderer.js";

/**
 * Headless CLI game engine for Zoo Escape.
 * Orchestrates level loading, move resolution, Cypher execution, and easter eggs.
 */
export class CliGame {
  constructor({ levels = [], initialLevelId = 1, client = null } = {}) {
    this.levels = levels;
    this.initialLevelId = initialLevelId;
    this.client = client || new RelateWasmClient();
    this.level = null;
    this.snapshot = { nodes: [], edges: [] };
    this.heistSession = new HeistSession();
    this.isWon = false;
    this.isZeroDay = false;
  }

  async init() {
    await this.client.init();
    await this.loadLevel(this.initialLevelId);
  }

  async loadLevel(levelId) {
    const target = this.levels.find((lvl) => lvl.id === Number(levelId)) || this.levels[0];
    if (!target) {
      throw new Error(`Level ${levelId} not found.`);
    }

    this.level = target;
    await this.client.executeBatch(target.cypherSeed);
    this.snapshot = await this.client.fetchFullGraph();
    this.heistSession.reset(target);
    this.isWon = false;
    this.isZeroDay = false;

    return {
      level: this.level,
      snapshot: this.snapshot
    };
  }

  async handleInput(input) {
    const trimmed = (input || "").trim();
    if (!trimmed) return null;

    const parsed = parseCommand(trimmed, this.snapshot);

    if (parsed.type === "empty") return null;

    if (parsed.type === "error") {
      return { error: parsed.message };
    }

    if (parsed.type === "meta") {
      return this._handleMeta(parsed);
    }

    if (parsed.type === "cypher") {
      return this._handleCypher(parsed);
    }

    if (parsed.type === "macro") {
      return this._handleMacro(parsed);
    }

    return { error: `Unrecognized command '${input}'. Type 'help' for instructions.` };
  }

  async _handleMeta(parsed) {
    const action = parsed.action;

    if (action === "help") {
      return { output: renderHelp() };
    }

    if (action === "map") {
      return { output: renderMap(this.snapshot, this.level) };
    }

    if (action === "status") {
      return { output: renderSquadHud(this.snapshot, this.heistSession) };
    }

    if (action === "hint" || action === "solution") {
      return { output: this._getHint() };
    }

    if (action === "reset") {
      await this.loadLevel(this.level.id);
      return {
        output: `${c.yellow("🔄 Level reset.")}\n\n${renderMap(this.snapshot, this.level)}\n\n${renderSquadHud(this.snapshot, this.heistSession)}`,
        reset: true
      };
    }

    if (action === "levels") {
      const list = this.levels
        .map((lvl) => `  ${c.bold(`Level ${lvl.id}:`)} ${lvl.title} (Par: ${lvl.parMoves})`)
        .join("\n");
      return { output: `${c.bold("Campaign Levels:")}\n${list}` };
    }

    if (action === "level") {
      const lvlId = parsed.levelId;
      await this.loadLevel(lvlId);
      return {
        output: `${c.green(`📂 Loaded Level ${this.level.id}: ${this.level.title}`)}\n\n${renderMap(this.snapshot, this.level)}\n\n${renderSquadHud(this.snapshot, this.heistSession)}`,
        levelChanged: true
      };
    }

    if (action === "exit") {
      return { exit: true };
    }

    return { error: `Unknown meta action '${action}'.` };
  }

  async _handleCypher(parsed) {
    try {
      const start = performance.now();
      const res = await this.client.query(parsed.cypher);
      const durationMs = +(performance.now() - start).toFixed(2);

      if (parsed.isInspection) {
        return {
          isInspection: true,
          output: `${renderTable(res.data)}\n${c.dim(`(${res.data?.rows?.length || 0} rows in ${durationMs}ms)`)}`
        };
      }

      // Graph mutation: record move & check win condition
      this.heistSession.recordMove();
      this.snapshot = await this.client.fetchFullGraph();

      const winState = this._evaluateWinState();
      const card = renderCypherCard(parsed.cypher);

      const parts = [card];
      parts.push(c.green(`⚡ Mutation executed in ${durationMs}ms.`));

      if (winState.hasWon) {
        this.isWon = true;
        this.isZeroDay = winState.isZeroDay;
        parts.push("");
        parts.push(winState.isZeroDay ? renderZeroDayBanner(this.heistSession.movesUsed, this.heistSession.parMoves) : renderVictoryBanner(winState.stars, this.heistSession.movesUsed, this.heistSession.parMoves));
      }

      return {
        output: parts.join("\n"),
        cypher: parsed.cypher,
        won: this.isWon,
        zeroDay: this.isZeroDay
      };
    } catch (err) {
      return { error: `Cypher Error: ${err.message}` };
    }
  }

  async _handleMacro(parsed) {
    try {
      const cypher = parsed.cypher;
      await this.client.query(cypher);
      this.heistSession.recordMove();
      this.snapshot = await this.client.fetchFullGraph();

      const winState = this._evaluateWinState();
      const card = renderCypherCard(cypher);

      const emoji = parsed.animal.props?.emoji || "🐾";
      const name = parsed.animal.props?.name || "Animal";
      const actionMsg = `${emoji} ${c.bold(name)} executed: ${c.cyan(parsed.action.label || parsed.verb)}`;

      const parts = [card, "", actionMsg];

      if (winState.hasWon) {
        this.isWon = true;
        this.isZeroDay = winState.isZeroDay;
        parts.push("");
        parts.push(winState.isZeroDay ? renderZeroDayBanner(this.heistSession.movesUsed, this.heistSession.parMoves) : renderVictoryBanner(winState.stars, this.heistSession.movesUsed, this.heistSession.parMoves));
      }

      return {
        output: parts.join("\n"),
        cypher,
        won: this.isWon,
        zeroDay: this.isZeroDay
      };
    } catch (err) {
      return { error: `Execution Error: ${err.message}` };
    }
  }

  _evaluateWinState() {
    const nodes = this.snapshot.nodes || [];
    const edges = this.snapshot.edges || [];
    const animals = nodes.filter((n) => {
      const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
      return lbls.includes("Animal");
    });

    const totalAnimals = animals.length;
    const escapedCount = animals.filter((a) => a.props?.escaped === true).length;
    const hasWon = totalAnimals > 0 && escapedCount === totalAnimals;

    if (!hasWon) {
      return { hasWon: false, isZeroDay: false, stars: 0 };
    }

    // Check Zero-Day condition:
    // 1. Moves <= 1 when par > 3
    // 2. OR any gate is still locked
    const lockedGates = edges.filter(
      (e) => e.type === "CONNECTS_TO" && e.props?.locked === true
    );
    const par = this.heistSession.parMoves;
    const moves = this.heistSession.movesUsed;

    const isZeroDay = (moves <= 1 && par > 3) || lockedGates.length > 0;
    const stars = isZeroDay ? 5 : this.heistSession.getStars();

    return {
      hasWon: true,
      isZeroDay,
      stars
    };
  }

  _getHint() {
    const steps = this.level?.solutionSteps || [];
    if (steps.length === 0) {
      return c.dim("No pre-computed hints available for this level.");
    }

    const currentStepIdx = this.heistSession.movesUsed;
    if (currentStepIdx < steps.length) {
      const nextStep = steps[currentStepIdx];
      return `${c.yellow("💡 Suggested Move:")} ${c.bold(nextStep)} (Step ${currentStepIdx + 1} of ${steps.length})`;
    }

    return c.green("🎉 You've reached or exceeded the optimal move sequence! Find the exit!");
  }
}
