// server.ts
import homepage from "./index.html";

const server = Bun.serve({
  port: 3000,
  routes: {
    "/": homepage,
  },
  // Serve static assets from ./public (for /dungeons/*.cypher and /assets/*.glb)
  async fetch(req) {
    const url = new URL(req.url);
    const file = Bun.file(`./public${url.pathname}`);
    if (url.pathname.startsWith("/assets/")) {
      const assetFile = Bun.file(`.${url.pathname}`);
      if (await assetFile.exists()) {
        const headers = url.pathname.endsWith(".glb")
          ? { "Content-Type": "model/gltf-binary" }
          : undefined;
        return new Response(assetFile, { headers });
      }
    }
    if (await file.exists()) {
      return new Response(file);
    }
    return new Response("Not Found", { status: 404 });
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Dungeon server running at ${server.url}`);
