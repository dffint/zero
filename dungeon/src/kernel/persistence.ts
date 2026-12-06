// src/kernel/persistence.ts
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export interface SavePackResult {
  filePath: string;
  compiledRl?: string;
  compiled: boolean;
}

/**
 * Saves an exported Cypher kernel pack to `src/kernel/packs/<packName>.cypher`.
 * If `compileRl` is true and the native `relate` CLI is found on PATH,
 * it compiles the pack into `public/kernels/kernels.rl`.
 */
export async function savePackToDisk(
  packName: string,
  cypherContent: string,
  options: {
    packsDir?: string;
    outDir?: string;
    compileRl?: boolean;
  } = {}
): Promise<SavePackResult> {
  const packsDir = options.packsDir ?? "./src/kernel/packs";
  const outDir = options.outDir ?? "./public/kernels";

  mkdirSync(packsDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  const filePath = join(packsDir, `${packName}.cypher`);
  writeFileSync(filePath, cypherContent, "utf-8");

  let compiled = false;
  let compiledRl: string | undefined;

  if (options.compileRl && typeof Bun !== "undefined") {
    const hasRelateCli = Boolean(Bun.which("relate"));
    if (hasRelateCli) {
      compiledRl = join(outDir, "kernels.rl");
      try {
        const proc = Bun.spawn(["relate", "--database", compiledRl, "query"], {
          stdin: new Response(cypherContent),
          stdout: "ignore",
          stderr: "pipe",
        });
        const exitCode = await proc.exited;
        if (exitCode === 0) {
          compiled = true;
        }
      } catch {
        compiled = false;
      }
    }
  }

  return {
    filePath,
    compiledRl,
    compiled,
  };
}
