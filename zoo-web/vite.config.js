import { defineConfig } from "vite";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

function apiLevelsPlugin() {
  return {
    name: "api-levels-plugin",
    configureServer(server) {
      const levelsDir = join(import.meta.dirname, "levels");

      async function parseCypherLevel(filePath, fallbackId) {
        const text = await readFile(filePath, "utf-8");
        const idMatch = text.match(/id:\s*(\d+)/);
        const titleMatch = text.match(/title:\s*['"]([^'"]+)['"]/);
        const parMatch = text.match(/parMoves:\s*(\d+)/);
        const id = idMatch ? Number(idMatch[1]) : fallbackId;
        const parMoves = parMatch ? Number(parMatch[1]) : 8;
        return {
          id,
          title: titleMatch ? titleMatch[1] : `Level ${id}`,
          subtitle: `Level ${id} · Par ${parMoves} moves`,
          parMoves,
          cypherSeed: text
        };
      }

      async function loadAllLevels() {
        await mkdir(levelsDir, { recursive: true });
        const files = await readdir(levelsDir);
        const cypherFiles = files.filter((f) => f.endsWith(".cypher")).sort();
        const levels = [];

        if (cypherFiles.length > 0) {
          for (const file of cypherFiles) {
            try {
              const numMatch = file.match(/(\d+)/);
              const fallbackId = numMatch ? Number(numMatch[1]) : 1;
              const level = await parseCypherLevel(join(levelsDir, file), fallbackId);
              levels.push(level);
            } catch (err) {
              console.error(`Skipping invalid .cypher level file ${file}:`, err);
            }
          }
        } else {
          const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();
          for (const file of jsonFiles) {
            try {
              const raw = await readFile(join(levelsDir, file), "utf-8");
              levels.push(JSON.parse(raw));
            } catch (err) {
              console.error(`Skipping invalid level file ${file}:`, err);
            }
          }
        }
        return levels.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
      }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${req.headers.host}`);

        if (req.method === "GET" && url.pathname === "/api/levels") {
          try {
            const levels = await loadAllLevels();
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify(levels));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        const match = url.pathname.match(/^\/api\/levels\/(\d+)$/);
        if (req.method === "POST" && match) {
          let body = "";
          req.on("data", (chunk) => { body += chunk; });
          req.on("end", async () => {
            try {
              const parsed = JSON.parse(body);
              const id = Number(match[1]);
              parsed.id = id;
              const padded = String(id).padStart(2, "0");
              const jsonPath = join(levelsDir, `level-${padded}.json`);
              await writeFile(jsonPath, JSON.stringify(parsed, null, 2), "utf-8");
              if (parsed.cypherSeed) {
                const cypherPath = join(levelsDir, `level-${padded}.cypher`);
                await writeFile(cypherPath, parsed.cypherSeed, "utf-8");
              }

              // Recompile canonical data/zoo-escape.rl if script is present
              try {
                const rootDir = join(import.meta.dirname, "..");
                const pythonCmd = (await Bun.file(join(import.meta.dirname, ".venv/bin/python")).exists())
                  ? join(import.meta.dirname, ".venv/bin/python")
                  : "python3";
                Bun.spawn([pythonCmd, "tools/build_db.py"], {
                  cwd: import.meta.dirname,
                  stdout: "ignore",
                  stderr: "ignore"
                });
              } catch (err) {
                // Ignore if tool is not present
              }

              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify({ ok: true, saved: `levels/level-${padded}.cypher` }));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [apiLevelsPlugin()],
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    exclude: ["@relate/relate-wasm"],
  },
});
