#!/usr/bin/env bun
import { spawn } from "child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { connectWsWithRetry } from "./swarm-bot";

function getArg(names: string[]): string | undefined {
  for (let i = 0; i < Bun.argv.length; i++) {
    const arg = Bun.argv[i];
    for (const name of names) {
      if (arg === name && i + 1 < Bun.argv.length) return Bun.argv[i + 1];
      if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
    }
  }
  return undefined;
}

const cypherArg = getArg(["--cypher", "--file", "-c", "-f"]) ?? Bun.env.CYPHER_FILE;
const seedArg = getArg(["--seed", "-s", "--level", "-l"]) ?? Bun.env.SEED ?? "floor-01";
const roomsArg = getArg(["--rooms", "-r"]) ?? Bun.env.ROOMS ?? "6";
const portArg = getArg(["--port", "-p"]) ?? Bun.env.PORT ?? "3000";
const stepArg = getArg(["--step", "--delay", "-d"]) ?? "650ms";
const keepAlive = Bun.argv.includes("--keep-alive") || Bun.argv.includes("--serve");

const serverArgs = ["server.ts", "--ws", "--port", portArg];
if (cypherArg && existsSync(cypherArg)) {
  serverArgs.push("--cypher", cypherArg);
} else if (seedArg) {
  serverArgs.push("--seed", seedArg, "--rooms", roomsArg);
}

console.log(`
================================================================================
  🏰 Relate Dungeon Crawler — Authoritative 3D WebSocket Swarm Demo
================================================================================
  • 3D Web Interface: http://localhost:${portArg}/
  • WebSocket Server: ws://localhost:${portArg}/ws
  • Level Target:     ${cypherArg ?? seedArg}
  • Telemetry Mode:   In-Graph Macros + Expanded OpenCypher AST
================================================================================
`);

// 1. Start authoritative WebSocket server in background
const serverProc = spawn("bun", serverArgs, {
  cwd: resolve(import.meta.dir, ".."),
  stdio: ["ignore", "pipe", "inherit"],
});

serverProc.stdout.on("data", (data) => {
  const line = data.toString().trim();
  if (line) console.log(`[Server] ${line}`);
});

const cleanup = () => {
  try {
    serverProc.kill("SIGTERM");
  } catch {}
};
process.on("SIGINT", () => {
  cleanup();
  process.exit(0);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(0);
});

// 2. Wait for WebSocket server readiness
const wsUrl = `ws://localhost:${portArg}/ws`;
try {
  const { ws } = await connectWsWithRetry(wsUrl, 40, 200);
  ws.close();
} catch (err) {
  console.error(`[Error] Failed to connect to server at ${wsUrl}:`, err);
  cleanup();
  process.exit(1);
}

// 3. Launch autonomous swarm bot against the server
const botArgs = [
  "scripts/swarm-bot.ts",
  "--url",
  wsUrl,
  "--cypher",
  "--expand",
  "--step",
  stepArg,
];
if (cypherArg && existsSync(cypherArg)) {
  botArgs.push("--cypher-file", cypherArg);
}

const botProc = spawn("bun", botArgs, {
  cwd: resolve(import.meta.dir, ".."),
  stdio: "inherit",
});

botProc.on("exit", (code) => {
  if (keepAlive) {
    console.log(`
================================================================================
  🎉 Swarm Solve Complete!
  3D Web Server remains live at http://localhost:${portArg}/
  Press Ctrl+C to terminate.
================================================================================
`);
  } else {
    cleanup();
    process.exit(code ?? 0);
  }
});
