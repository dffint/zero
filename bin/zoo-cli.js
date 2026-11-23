#!/usr/bin/env bun
import readline from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CliGame } from "../src/cli/cli-game.js";
import { c, renderMap, renderSquadHud, stripAnsi } from "../src/cli/ascii-renderer.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

// Parse a declarative .cypher level file
function parseCypherLevel(filePath, fallbackId) {
  const text = fs.readFileSync(filePath, "utf-8");
  const idMatch = text.match(/id:\s*(\d+)/);
  const titleMatch = text.match(/title:\s*['"]([^'"]+)['"]/);
  const subtitleMatch = text.match(/subtitle:\s*['"]([^'"]+)['"]/);
  const parMatch = text.match(/parMoves:\s*(\d+)/);
  const verbsMatch = text.match(/unlockedVerbs:\s*\[([^\]]+)\]/);
  const verbs = verbsMatch
    ? verbsMatch[1].split(",").map((s) => s.trim().replace(/['"]/g, ""))
    : ["TRAVERSE", "TAKE", "UNLOCK", "ESCAPE"];

  const id = idMatch ? Number(idMatch[1]) : fallbackId;
  return {
    id,
    title: titleMatch ? titleMatch[1] : `Level ${id}`,
    subtitle: subtitleMatch ? subtitleMatch[1] : `Par ${parMatch ? parMatch[1] : 8} moves`,
    parMoves: parMatch ? Number(parMatch[1]) : 8,
    unlockedVerbs: verbs,
    cypherSeed: text
  };
}

// Load campaign levels 1 through 7 (.cypher first, .json fallback)
function loadCampaignLevels() {
  const levels = [];
  for (let i = 1; i <= 7; i++) {
    const padded = String(i).padStart(2, "0");
    const cypherPath = path.join(rootDir, "levels", `level-${padded}.cypher`);
    const jsonPath = path.join(rootDir, "levels", `level-${padded}.json`);

    if (fs.existsSync(cypherPath)) {
      levels.push(parseCypherLevel(cypherPath, i));
    } else if (fs.existsSync(jsonPath)) {
      const data = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
      levels.push(data);
    }
  }
  return levels;
}

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  let levelId = 1;
  let execCommands = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-l" || arg === "--level") {
      levelId = parseInt(args[++i], 10) || 1;
    } else if (arg === "-e" || arg === "--exec") {
      execCommands = args[++i];
    } else if (arg === "-h" || arg === "--help") {
      console.log(`
Zoo Escape - Terminal Hacker Edition
Usage:
  zoo-cli [options]

Options:
  -l, --level <num>    Start on level <num> (1 to 7, default: 1)
  -e, --exec "<cmds>"  Execute semicolon-separated commands non-interactively
  -h, --help           Show this help message
`);
      process.exit(0);
    }
  }

  return { levelId, execCommands };
}

// Dynamic tab-completion helper for readline
function createCompleter(game) {
  return function completer(linePartial) {
    const keywords = [
      "move", "take", "crack", "unlock", "trade", "drop", "escape",
      "map", "status", "hint", "solution", "reset", "levels", "level",
      "help", "exit", "quit", "cypher", "MATCH", "RETURN", "SET"
    ];

    const snapshot = game.snapshot || { nodes: [] };
    const dynamicTokens = [];

    for (const node of snapshot.nodes || []) {
      const name = node.props?.name;
      if (name) {
        dynamicTokens.push(name);
        dynamicTokens.push(name.toLowerCase());
      }
    }

    const pool = Array.from(new Set([...keywords, ...dynamicTokens]));
    const hits = pool.filter((c) => c.toLowerCase().startsWith(linePartial.toLowerCase()));
    return [hits.length ? hits : pool, linePartial];
  };
}

async function main() {
  const { levelId, execCommands } = parseArgs();
  const levels = loadCampaignLevels();

  if (levels.length === 0) {
    console.error("Error: No level files found in levels/ directory.");
    process.exit(1);
  }

  const game = new CliGame({ levels, initialLevelId: levelId });
  await game.init();

  // Non-interactive batch execution mode
  if (execCommands) {
    const commands = execCommands.split(";").map((s) => s.trim()).filter(Boolean);
    for (const cmd of commands) {
      console.log(`\n${c.bold(`zoo> ${cmd}`)}`);
      const res = await game.handleInput(cmd);
      if (res?.error) {
        console.error(c.red(`❌ ${res.error}`));
      } else if (res?.output) {
        console.log(res.output);
      }
    }
    process.exit(0);
  }

  // Interactive REPL Mode
  console.log(`
${c.bold(c.cyan("╔═══════════════════════════════════════════════════════════════╗"))}
${c.bold(c.cyan("║           🐾 ZOO ESCAPE: TERMINAL HACKER EDITION 🐾           ║"))}
${c.bold(c.cyan("║   Every Game Action is a Live Cypher Graph Mutation!          ║"))}
${c.bold(c.cyan("╚═══════════════════════════════════════════════════════════════╝"))}
`);

  console.log(renderMap(game.snapshot, game.level));
  console.log("");
  console.log(renderSquadHud(game.snapshot, game.heistSession));
  console.log(`\nType ${c.bold("'help'")} for available commands or ${c.bold("'hint'")} for guidance.\n`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    completer: createCompleter(game),
    prompt: `${c.cyan("zoo")}> `
  });

  rl.prompt();

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      rl.prompt();
      return;
    }

    const res = await game.handleInput(trimmed);

    if (res?.exit) {
      console.log(c.yellow("👋 Exiting Zoo Escape. Until next breakout!"));
      rl.close();
      process.exit(0);
    }

    if (res?.error) {
      console.log(c.red(`❌ ${res.error}`));
    } else if (res?.output) {
      console.log(`\n${res.output}\n`);
    }

    // If victory achieved and not zero-day, ask to advance
    if (res?.won) {
      if (game.level.id < levels.length) {
        const nextId = game.level.id + 1;
        console.log(c.green(`✨ Press Enter or type 'level ${nextId}' to advance to Level ${nextId}!`));
      } else {
        console.log(c.bold(c.brightYellow("🏆 YOU HAVE CONQUERED ALL 7 ZOO ESCAPE CAMPAIGN LEVELS! 🏆")));
      }
    }

    rl.prompt();
  });

  rl.on("close", () => {
    process.exit(0);
  });
}

main().catch((err) => {
  console.error("Fatal Error:", err);
  process.exit(1);
});
