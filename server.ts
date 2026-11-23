import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname } from "node:path";

const PORT = 3000;
const ROOT_DIR = import.meta.dir;
const LEVELS_DIR = join(ROOT_DIR, "levels");

await mkdir(LEVELS_DIR, { recursive: true });

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".ts": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

async function parseCypherLevel(filePath: string, fallbackId: number) {
  const text = await readFile(filePath, "utf-8");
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

async function loadAllLevels() {
  const files = await readdir(LEVELS_DIR);
  const cypherFiles = files.filter((f) => f.endsWith(".cypher")).sort();
  const levels = [];

  if (cypherFiles.length > 0) {
    for (const file of cypherFiles) {
      try {
        const numMatch = file.match(/(\d+)/);
        const fallbackId = numMatch ? Number(numMatch[1]) : 1;
        const level = await parseCypherLevel(join(LEVELS_DIR, file), fallbackId);
        levels.push(level);
      } catch (err) {
        console.error(`Skipping invalid .cypher level file ${file}:`, err);
      }
    }
  } else {
    // Fallback to legacy .json files if no .cypher files are present
    const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();
    for (const file of jsonFiles) {
      try {
        const raw = await readFile(join(LEVELS_DIR, file), "utf-8");
        levels.push(JSON.parse(raw));
      } catch (err) {
        console.error(`Skipping invalid level file ${file}:`, err);
      }
    }
  }

  return levels.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/api/levels") {
      const levels = await loadAllLevels();
      return Response.json(levels);
    }

    if (url.pathname === "/@relate/relate-wasm") {
      const pkgPath = join(ROOT_DIR, "node_modules/@relate/relate-wasm/package.json");
      const pkg = JSON.parse(await readFile(pkgPath, "utf-8"));
      const entry = pkg.exports?.["."]?.default || pkg.main || "relate.js";
      return Response.redirect(new URL(`/node_modules/@relate/relate-wasm/${entry}`, url.origin), 302);
    }

    const levelMatch = url.pathname.match(/^\/api\/levels\/(\d+)$/);
    if (req.method === "POST" && levelMatch) {
      const id = Number(levelMatch[1]);
      const body = await req.json();
      body.id = id;
      const padded = String(id).padStart(2, "0");
      const jsonPath = join(LEVELS_DIR, `level-${padded}.json`);
      await writeFile(jsonPath, JSON.stringify(body, null, 2), "utf-8");

      if (body.cypherSeed) {
        const cypherPath = join(LEVELS_DIR, `level-${padded}.cypher`);
        await writeFile(cypherPath, body.cypherSeed, "utf-8");
      }

      // Recompile canonical data/zoo-escape.rl
      try {
        const pythonCmd = (await Bun.file(join(ROOT_DIR, ".venv/bin/python")).exists())
          ? join(ROOT_DIR, ".venv/bin/python")
          : "python3";
        Bun.spawn([pythonCmd, "tools/build_db.py"], {
          cwd: ROOT_DIR,
          stdout: "ignore",
          stderr: "ignore"
        });
      } catch (err) {
        console.warn("Could not trigger build_db.py automatically:", err);
      }

      return Response.json({ ok: true, saved: `levels/level-${padded}.cypher` });
    }

    let reqPath = url.pathname === "/" ? "/index.html" : url.pathname;
    const filePath = join(ROOT_DIR, reqPath);
    const file = Bun.file(filePath);

    if (await file.exists()) {
      const ext = extname(filePath);
      return new Response(file, {
        headers: {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Embedder-Policy": "require-corp"
        }
      });
    }

    return new Response("Not Found", { status: 404 });
  }
});

console.log(`🐾 Zoo Escape server running at http://localhost:${PORT}`);
