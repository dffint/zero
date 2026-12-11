#!/usr/bin/env bun
import { existsSync, statSync } from "fs";
import { resolve } from "path";
import { spawnSync } from "child_process";

console.log(`
================================================================================
  ZERO (Zero Escape Realm Operator) — Relate All The Way Down
  NODES 2026: Relate by Neo4j Hackathon Submission
================================================================================
`);

console.log("🔍 Checking persistent binary Relate (.rl) stores...");
const stores = [
  { path: "zoo-web/data/zoo-escape.rl", label: "Zoo Web Multi-Level Database" },
  { path: "zoo-web/data/zoo-seed.rl", label: "Zoo Web Baseline Seed Database" },
  { path: "dungeon/public/kernels/kernels.rl", label: "Dungeon Macro Kernel Store" },
  { path: "dungeon/public/dungeons/floor-01.rl", label: "Dungeon Floor 1 Graph" },
  { path: "dungeon/public/dungeons/floor-03.rl", label: "Dungeon Floor 3 Graph" },
  { path: "explorer/memory/collective/collective_swarm.rl", label: "Explorer Collective Memory" },
];

let allStoresExist = true;
for (const s of stores) {
  const full = resolve(process.cwd(), s.path);
  if (existsSync(full)) {
    const sizeKb = (statSync(full).size / 1024).toFixed(1);
    console.log(`  ✅ [${sizeKb.padStart(7)} KB] ${s.path.padEnd(45)} (${s.label})`);
  } else {
    console.log(`  ❌ [ Missing  ] ${s.path.padEnd(45)} (${s.label})`);
    allStoresExist = false;
  }
}

console.log("\n--------------------------------------------------------------------------------");
console.log("⚡ Step 1: Relate WASM In-Memory Execution (Zoo CLI)");
console.log("--------------------------------------------------------------------------------");
const cliRun = spawnSync("bun", ["./bin/zoo-cli.js", "-l", "1", "-e", "status"], {
  cwd: resolve(process.cwd(), "zoo-web"),
  encoding: "utf-8",
});
if (cliRun.stdout) {
  console.log(cliRun.stdout.trim());
}

console.log("\n--------------------------------------------------------------------------------");
console.log("🧠 Step 2: 4D Cognitive Difficulty Grading (Go zoo-eval)");
console.log("--------------------------------------------------------------------------------");
const evalBinPath = resolve(process.cwd(), "zoo-eval/bin/zoo-eval");
if (!existsSync(evalBinPath)) {
  console.log("  Building zoo-eval binary with Go...");
  spawnSync("go", ["build", "-o", "bin/zoo-eval", "./cmd/zoo-eval"], {
    cwd: resolve(process.cwd(), "zoo-eval"),
    encoding: "utf-8",
  });
}
const evalRun = spawnSync("./bin/zoo-eval", ["grade", "-level", "1"], {
  cwd: resolve(process.cwd(), "zoo-eval"),
  encoding: "utf-8",
});
if (evalRun.stdout) {
  console.log(evalRun.stdout.trim());
}

console.log("\n--------------------------------------------------------------------------------");
console.log("⚔️ Step 3: Dungeon Unit Verification (In-Graph Kernel Macros & AI Swarm)");
console.log("--------------------------------------------------------------------------------");
const testRun = spawnSync("bun", ["test"], {
  cwd: resolve(process.cwd(), "dungeon"),
  encoding: "utf-8",
});
if (testRun.stdout) {
  console.log(testRun.stdout.trim().split("\n").slice(-4).join("\n"));
}

console.log("\n--------------------------------------------------------------------------------");
console.log("🌀 Step 4: Multiverse Transpilation (Zoo Escape Level 11 -> 3D Dungeon Floor)");
console.log("--------------------------------------------------------------------------------");
const transpileRun = spawnSync("bun", ["scripts/zoo2dungeon/index.ts", "zoo-web/levels/level-11.cypher", "--register"], {
  cwd: process.cwd(),
  encoding: "utf-8",
});
if (transpileRun.stdout) {
  console.log(transpileRun.stdout.trim());
}

console.log(`
================================================================================
🎉 Verification Complete!
================================================================================

To explore interactively:
  • Video Demo (95s):   diagrams/video.webm
  • Zoo Web Interface:  bun run game:dev      -> http://localhost:5173
  • Dungeon 3D Swarm:   bun run dungeon-demo
                        (Or visual UI: cd dungeon && bun server.ts --ws
                         Open http://localhost:3000, then run: bun run swarm)
  • Transpiled Co-Op:   bun run zoo2dungeon zoo-web/levels/level-11.cypher --register
                        cd dungeon && bun scripts/run-ws-demo.ts --cypher public/dungeons/floor-zoo-11.cypher
`);
