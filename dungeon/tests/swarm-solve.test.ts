import { describe, expect, test } from "bun:test";
import { startAgentServer } from "../scripts/agent-server";
import { runHeroAgent } from "../scripts/swarm-bot";

describe("Multi-Agent Swarm Co-Op Solver", () => {
  test("concurrent WebSocket hero agents fetch potion, trade, unlock exit, and escape together", async () => {
    const server = await startAgentServer(0, "swarm-coop-seed");
    const wsUrl = `ws://localhost:${server.port}`;

    try {
      // 1. Discover which heroes exist on this floor via a quick probe client
      const probe = new WebSocket(wsUrl);
      await new Promise<void>((res) => (probe.onopen = () => res()));
      const heroIds: string[] = await new Promise((resolve) => {
        probe.onmessage = (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === "CYPHER_RESULT") {
            resolve(msg.rows.map((r: any) => (Array.isArray(r) ? r[0] : r.id)));
          }
        };
        probe.send(JSON.stringify({ type: "CYPHER", cypher: "MATCH (h:Hero) RETURN h.id AS id" }));
      });
      probe.close();

      expect(heroIds.length).toBeGreaterThanOrEqual(2);

      // 2. Launch an independent WebSocket agent for every hero concurrently
      await Promise.all(heroIds.map((id) => runHeroAgent(wsUrl, id, 15)));

      // 3. Verify via a final probe that every hero is standing in the isExit zone
      const verifyWs = new WebSocket(wsUrl);
      await new Promise<void>((res) => (verifyWs.onopen = () => res()));
      const finalState: any = await new Promise((resolve) => {
        verifyWs.onmessage = (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === "STATE") resolve(msg);
        };
        verifyWs.send(JSON.stringify({ type: "OBSERVE", heroId: heroIds[0]! }));
      });
      verifyWs.close();

      expect(finalState.escaped).toBe(true);
    } finally {
      server.stop(true);
    }
  }, 30000);
});
