import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";

export interface BuildOptions {
  seed: string;
  roomCount?: number;
  outDir?: string;
  runCompiler?: (cypherPath: string, rlPath: string) => Promise<void>;
}

async function defaultRelateCompiler(cypherPath: string, rlPath: string) {
  const proc = Bun.spawn(["relate", "--database", rlPath, "query"], {
    stdin: Bun.file(cypherPath),
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Relate CLI failed with exit code ${exitCode}`);
  }
}

export async function buildDungeonArtifact(opts: BuildOptions) {
  const outDir = opts.outDir ?? "./public/dungeons";
  const roomCount = opts.roomCount ?? 8;
  const compiler = opts.runCompiler ?? defaultRelateCompiler;

  mkdirSync(outDir, { recursive: true });

  const layout = generateDungeon(opts.seed, roomCount);
  const cypher = dungeonToCypher(layout);

  const cypherPath = join(outDir, `${opts.seed}.cypher`);
  const rlPath = join(outDir, `${opts.seed}.rl`);

  writeFileSync(cypherPath, cypher, "utf-8");
  await compiler(cypherPath, rlPath);

  return { cypherPath, rlPath, layout };
}

// Allow direct CLI execution: `bun run scripts/build-dungeons.ts seed-01`
if (import.meta.main) {
  const seed = Bun.argv[2] ?? "seed-01";
  const count = Number(Bun.argv[3] ?? 8);
  const res = await buildDungeonArtifact({ seed, roomCount: count });
  console.log(`Built ${res.cypherPath} -> ${res.rlPath}`);
}
