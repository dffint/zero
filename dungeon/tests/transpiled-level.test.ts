import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { startAgentServer } from "../scripts/agent-server";
import { runHeroAgent } from "../scripts/swarm-bot";
import { solveDungeon } from "../src/kernel/swarm-solver";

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

  test("swarm solvers solve trait-restricted level (heavy trait bypasses heavy_grate)", async () => {
    const cypherScript = `
CREATE (z0:Zone {id: 'z0', name: 'Starting Courtyard', isExit: false, biome: 'courtyard', x: 0, y: 0})
CREATE (z1:Zone {id: 'z1', name: 'Grated Hall', isExit: false, biome: 'hall', x: 1, y: 0})
CREATE (z2:Zone {id: 'z2', name: 'Service Exit', isExit: true, biome: 'exit', x: 2, y: 0})
CREATE (h0:Hero {id: 'h0', name: 'Ellie', role: 'elephant', trait: 'heavy', glb: 'ellie.glb', hp: 20, maxHp: 20})
CREATE (h1:Hero {id: 'h1', name: 'Milo', role: 'climber', trait: 'climber', glb: 'milo.glb', hp: 20, maxHp: 20})
CREATE (h0)-[:IN_ZONE]->(z0)
CREATE (h1)-[:IN_ZONE]->(z0)
CREATE (z0)-[:CONNECTS_TO {direction: 'E', locked: true, lockType: 'heavy_grate'}]->(z1)
CREATE (z1)-[:CONNECTS_TO {direction: 'W', locked: true, lockType: 'heavy_grate'}]->(z0)
CREATE (z1)-[:CONNECTS_TO {direction: 'E', locked: false}]->(z2)
CREATE (z2)-[:CONNECTS_TO {direction: 'W', locked: false}]->(z1)
`;

    const server = await startAgentServer({ port: 0, cypherScript });
    try {
      // 1. Verify kernel solveDungeon unlocks heavy_grate using Ellie's heavy trait
      const solveResult = await solveDungeon(server.repo, server.driver, server.bus, { stepDelayMs: 0 });
      expect(solveResult.ok).toBe(true);
      expect(solveResult.escaped).toBe(true);

      // 2. Restart server to verify autonomous WebSocket swarm bots
      server.stop(true);
      const botServer = await startAgentServer({ port: 0, cypherScript });
      const botWsUrl = `ws://localhost:${botServer.port}`;

      try {
        const heroIds = ["h0", "h1"];
        await Promise.all(heroIds.map((id) => runHeroAgent(botWsUrl, id, 10)));

        const verifyWs = new WebSocket(botWsUrl);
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
        botServer.stop(true);
      }
    } finally {
      // server already stopped or handled in outer block
    }
  }, 15000);

  test("swarm solvers solve live-generated Level 653 when present (floor-zoo-653.cypher)", async () => {
    const cypherFile = resolve(__dirname, "../public/dungeons/floor-zoo-653.cypher");
    if (!existsSync(cypherFile)) {
      // Level 653 is generated live in demo/multiverse-transpiler.sh and not shipped statically
      return;
    }

    const server = await startAgentServer({ port: 0, cypherFile });
    try {
      const solveResult = await solveDungeon(server.repo, server.driver, server.bus, { stepDelayMs: 0 });
      expect(solveResult.ok).toBe(true);
      expect(solveResult.escaped).toBe(true);

      server.stop(true);
      const botServer = await startAgentServer({ port: 0, cypherFile });
      const botWsUrl = `ws://localhost:${botServer.port}`;

      try {
        const probe = new WebSocket(botWsUrl);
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

        await Promise.all(heroIds.map((id) => runHeroAgent(botWsUrl, id, 10)));

        const verifyWs = new WebSocket(botWsUrl);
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
        botServer.stop(true);
      }
    } finally {
      // server already stopped
    }
  }, 20000);
});
