import { mkdirSync, rmSync, writeFileSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { generateDungeon, type HeroTemplate } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { kernelToCypher } from "../src/gen/kernel";
import type { LevelManifestEntry } from "../src/ui/level-select";

export interface BuildOptions {
  seed: string;
  roomCount?: number;
  party?: HeroTemplate[];
  outDir?: string;
  runCompiler?: (cypherPath: string, rlPath: string) => Promise<void>;
}

export const CAMPAIGN_LEVELS: Array<{
  id: string;
  title: string;
  roomCount: number;
  party: HeroTemplate[];
}> = [
  {
    id: "floor-01",
    title: "Floor 1: Sunken Crypt",
    roomCount: 6,
    party: [
      { id: "h0", name: "Aric", role: "fighter", glb: "skeleton.glb", hp: 20, maxHp: 20 },
      { id: "h1", name: "Lyra", role: "rogue", glb: "skeleton.glb", hp: 14, maxHp: 14 },
    ],
  },
  {
    id: "floor-02",
    title: "Floor 2: Overgrown Ruins",
    roomCount: 9,
    party: [
      { id: "h_cleric", name: "Bram", role: "cleric", glb: "skeleton.glb", hp: 18, maxHp: 18 },
      { id: "h_ranger", name: "Sera", role: "ranger", glb: "skeleton.glb", hp: 16, maxHp: 16 },
      { id: "h_mage", name: "Vael", role: "mage", glb: "skeleton.glb", hp: 12, maxHp: 12 },
    ],
  },
  {
    id: "floor-03",
    title: "Floor 3: Obsidian Sanctum",
    roomCount: 12,
    party: [
      { id: "h0", name: "Aric", role: "fighter", glb: "skeleton.glb", hp: 24, maxHp: 24 },
      { id: "h_mage", name: "Vael", role: "mage", glb: "skeleton.glb", hp: 14, maxHp: 14 },
    ],
  },
];

export async function defaultRelateCompiler(cypherPath: string, rlPath: string) {
  rmSync(rlPath, { force: true });
  const proc = Bun.spawn(["relate", "--database", rlPath, "query"], {
    stdin: Bun.file(cypherPath),
    stdout: "pipe",
    stderr: "pipe",
  });
  const exitCode = await proc.exited;
  const stderrText = await new Response(proc.stderr).text();

  if (exitCode !== 0) {
    throw new Error(`Relate CLI failed with exit code ${exitCode}:\n${stderrText}`);
  }

  // Benign notice filter: suppress advisory "note: write statement ... changed nothing"
  const warnings = stderrText
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("note:"))
    .join("\n");
  if (warnings) {
    console.warn(warnings);
  }
}

export async function buildKernelBundle(
  kernelsSrcDir = "./src/kernel/packs",
  outDir = "./public/kernels",
  compileRl = true
) {
  mkdirSync(outDir, { recursive: true });
  const files = readdirSync(kernelsSrcDir)
    .filter((f) => f.endsWith(".cypher"))
    .sort();

  const combined = files
    .map((f) => readFileSync(join(kernelsSrcDir, f), "utf-8"))
    .join("\n\n");

  const kernelsDir = join(outDir, "kernels.cypher");
  writeFileSync(kernelsDir, combined, "utf-8");

  const tempCypherPath = join(outDir, ".combined-kernels.tmp.cypher");
  const rlPath = join(outDir, "kernels.rl");

  try {
    writeFileSync(tempCypherPath, combined, "utf-8");
    if (compileRl) {
      await defaultRelateCompiler(tempCypherPath, rlPath);
    }
  } finally {
    rmSync(tempCypherPath, { force: true });
  }

  return { files, rlPath };
}

export async function buildDungeonArtifact(opts: BuildOptions) {
  const outDir = opts.outDir ?? "./public/dungeons";
  const roomCount = opts.roomCount ?? 8;

  mkdirSync(outDir, { recursive: true });

  const layout = generateDungeon(opts.seed, roomCount, opts.party);
  const cypher = dungeonToCypher(layout);

  const cypherPath = join(outDir, `${opts.seed}.cypher`);
  const rlPath = join(outDir, `${opts.seed}.rl`);

  writeFileSync(cypherPath, cypher, "utf-8");

  if (opts.runCompiler) {
    await opts.runCompiler(cypherPath, rlPath);
  }

  return { cypherPath, rlPath, layout };
}

export async function buildCampaignManifest(
  outDir = "./public/dungeons",
  compileRl = false
) {
  const manifest: LevelManifestEntry[] = [];

  for (const lvl of CAMPAIGN_LEVELS) {
    await buildDungeonArtifact({
      seed: lvl.id,
      roomCount: lvl.roomCount,
      party: lvl.party,
      outDir,
      runCompiler: compileRl ? defaultRelateCompiler : undefined,
    });

    manifest.push({
      id: lvl.id,
      title: lvl.title,
      roomCount: lvl.roomCount,
      cypherUrl: `/dungeons/${lvl.id}.cypher`,
      party: lvl.party,
    });
  }

  const manifestPath = join(outDir, "manifest.json");

  // Preserve any non-campaign levels already registered in the manifest (e.g. transpiled zoo levels)
  if (existsSync(manifestPath)) {
    try {
      const existing = JSON.parse(readFileSync(manifestPath, "utf-8")) as LevelManifestEntry[];
      const campaignIds = new Set(CAMPAIGN_LEVELS.map((lvl) => lvl.id));
      for (const entry of existing) {
        if (!campaignIds.has(entry.id)) {
          manifest.push(entry);
        }
      }
    } catch {
      // Ignore parse error and proceed with campaign levels
    }
  }

  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf-8");

  // Generate composable kernel packs
  await buildKernelBundle("./src/kernel/packs", "./public/kernels", compileRl);
  console.log(`Generated kernel packs at ./public/kernels/kernels.cypher`);

  return manifestPath;
}

// CLI Entrypoint: `bun run scripts/build-dungeons.ts` (add `--rl` to also compile .rl binaries)
if (import.meta.main) {
  const compileRl = Bun.argv.includes("--rl");
  const manifestPath = await buildCampaignManifest("./public/dungeons", compileRl);
  console.log(`Generated campaign levels and manifest at ${manifestPath}`);
}
