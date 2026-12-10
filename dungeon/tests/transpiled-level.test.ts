import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { startAgentServer } from "../scripts/agent-server";
import { runHeroAgent } from "../scripts/swarm-bot";

describe("Multiverse Transpiled Level Verification", () => {
  test("autonomous swarm bot solves transpiled Zoo Escape Level 11 (floor-zoo-11.cypher)", async () => {
    const cypherFile = resolve(__dirname, "../public/dungeons/floor-zoo-11.cypher");
    const server = await startAgentServer({ port: 0, cypherFile });
    const wsUrl = `ws://localhost:${server.port}`;

    try {
      // 1. Discover heroes on the transpiled floor
      const probe = new WebSocket(wsUrl);
      await new Promise<void>((res) => (probe.onopen = () => res()));
      const heroIds: string[] = await new Promise((res) => {
        probe.onmessage = (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === "CYPHER_RESULT") {
            res(msg.rows.map((r: any) => (Array.isArray(r) ? r[0] : r.id)));
          }
        };
        probe.send(JSON.stringify({ type: "CYPHER", cypher: "MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id" }));
      });
      probe.close();

      expect(heroIds).toEqual(["h0", "h1", "h2", "h3"]);

      // 2. Run swarm bot co-op solver on all 4 heroes concurrently
      await Promise.all(heroIds.map((id) => runHeroAgent(wsUrl, id, 10)));

      // 3. Verify all heroes escaped through the Service Exit
      const verifyWs = new WebSocket(wsUrl);
      await new Promise<void>((res) => (verifyWs.onopen = () => res()));
      const finalState: any = await new Promise((res) => {
        verifyWs.onmessage = (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === "STATE") res(msg);
        };
        verifyWs.send(JSON.stringify({ type: "OBSERVE", heroId: heroIds[0]! }));
      });
      verifyWs.close();

      expect(finalState.escaped).toBe(true);
    } finally {
      server.stop(true);
    }
  }, 15000);
});
