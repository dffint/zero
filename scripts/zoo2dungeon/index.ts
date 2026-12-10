#!/usr/bin/env bun
// scripts/zoo2dungeon/index.ts
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { basename, dirname, join, resolve } from "path";
import { RelateWasmDriver } from "../../dungeon/src/db/relate-driver";
import { defaultRelateCompiler } from "../../dungeon/scripts/build-dungeons";
import { registerInManifest, transpileZooToDungeon } from "./compiler";

function printUsage(): void {
  console.log(`
================================================================================
  🌌 Zoo2Dungeon: The Relate Multiverse Transpiler
================================================================================

Usage:
  bun run zoo2dungeon <input.cypher> [options]

Options:
  -o, --out <path>         Output path for converted .cypher file
  --register               Automatically register in dungeon/public/dungeons/manifest.json
  --rl                     Compile binary .rl database using Relate CLI
  --all                    Transpile all levels in zoo-web/levels/
  -h, --help               Display this guide

Example:
  bun run zoo2dungeon zoo-web/levels/level-11.cypher --register --rl
`);
}

async function processFile(filePath: string, options: { out?: string; register?: boolean; rl?: boolean }) {
  const fullInputPath = resolve(process.cwd(), filePath);
  if (!existsSync(fullInputPath)) {
    console.error(`❌ Input file not found: ${filePath}`);
    process.exit(1);
  }

  const rawText = readFileSync(fullInputPath, "utf-8");
  const fileName = basename(filePath);
  const numMatch = fileName.match(/(\d+)/);
  const fallbackLevelId = numMatch ? numMatch[1] : "11";

  console.log(`\n⏳ Ingesting & Transpiling [${fileName}] with in-memory Relate WASM...`);
  const result = await transpileZooToDungeon(rawText, { levelId: fallbackLevelId });

  // Determine output path
  const paddedId = String(result.levelId).padStart(2, "0");
  const defaultOutPath = `dungeon/public/dungeons/floor-zoo-${paddedId}.cypher`;
  const outPath = resolve(process.cwd(), options.out ?? defaultOutPath);

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, result.cypher, "utf-8");

  // Validate resulting graph in fresh Relate WASM session to guarantee 100% Cypher compliance
  try {
    const checkDriver = await RelateWasmDriver.create(result.cypher);
    const countRows = await checkDriver.query<Record<string, unknown>>("MATCH (n) RETURN count(n) AS c");
    const count = countRows[0]?.c ?? 0;
    console.log(`  ✅ Relate Syntax Verification: Verified ${count} nodes in fresh Relate instance.`);
  } catch (err: any) {
    console.error(`  ❌ Output Cypher failed Relate syntax check: ${err.message}`);
    process.exit(1);
  }

  // Handle Manifest Registration
  if (options.register) {
    const manifestPath = "dungeon/public/dungeons/manifest.json";
    registerInManifest(manifestPath, result.manifestEntry);
    console.log(`  📋 Manifest: Registered '${result.manifestEntry.id}' into ${manifestPath}`);
  }

  // Handle Relate Binary Compilation (.rl)
  if (options.rl) {
    const rlPath = outPath.replace(/\.cypher$/, ".rl");
    try {
      await defaultRelateCompiler(outPath, rlPath);
      console.log(`  ⚡ Relate Binary: Compiled ${rlPath}`);
    } catch (err: any) {
      console.error(`  ❌ Failed to compile .rl binary: ${err.message}`);
      process.exit(1);
    }
  }

  // Print Summary
  console.log(`  🎮 Floor Title: "${result.title}"`);
  console.log(`  🗺️  Topology:    ${result.zones.length} cardinal rooms mapped to Three.js grid`);
  console.log(
    `  🦸 Heroes:      ${result.heroes.map((h) => `${h.name} (${h.role} -> ${h.glb})`).join(", ")}`
  );
  console.log(`  📦 Entities:    ${result.entities.map((e) => `${e.name} (${e.glb})`).join(", ")}`);
  if (result.validation.errors.length > 0) {
    console.log(`  ⚠️  Validation Errors: ${result.validation.errors.join("; ")}`);
  } else {
    console.log(`  ✨ Solvability: Exit sanctum topologically reachable by all heroes.`);
  }
  console.log(`  💾 Saved to:    ${outPath}`);
}

async function main() {
  const args = Bun.argv.slice(2);
  if (args.includes("-h") || args.includes("--help") || args.length === 0) {
    printUsage();
    return;
  }

  const register = args.includes("--register");
  const rl = args.includes("--rl");
  const all = args.includes("--all");
  const outIdx = args.indexOf("-o") !== -1 ? args.indexOf("-o") : args.indexOf("--out");
  const outPath = outIdx !== -1 ? args[outIdx + 1] : undefined;

  if (all) {
    const levelsDir = resolve(process.cwd(), "zoo-web/levels");
    const files = readdirSync(levelsDir).filter((f) => f.endsWith(".cypher")).sort();
    console.log(`\n🚀 Batch transpiling ${files.length} levels from ${levelsDir}...`);
    for (const f of files) {
      await processFile(join("zoo-web/levels", f), { register, rl });
    }
    console.log(`\n🎉 Batch transpilation complete!`);
    return;
  }

  const inputFile = args.find((a) => !a.startsWith("-"));
  if (!inputFile) {
    printUsage();
    return;
  }

  await processFile(inputFile, { out: outPath, register, rl });
}

main().catch((err) => {
  console.error("Transpiler Error:", err);
  process.exit(1);
});
