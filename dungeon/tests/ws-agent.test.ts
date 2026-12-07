import { describe, expect, test } from "bun:test";
import { startAgentServer } from "../scripts/agent-server";

describe("Standalone WebSocket AI Agent Protocol", () => {
  test("agent connects via WebSocket, queries raw Cypher, and executes commands", async () => {
    const server = await startAgentServer(0, "ws-test-seed"); // port 0 = OS-assigned free port

    try {
      const ws = new WebSocket(`ws://localhost:${server.port}`);
      const inbox: any[] = [];

      await new Promise<void>((resolve) => {
        ws.onopen = () => resolve();
      });

      ws.onmessage = (ev) => {
        inbox.push(JSON.parse(String(ev.data)));
      };

      const sendAndWait = async (payload: unknown, expectedType: string) => {
        inbox.length = 0;
        ws.send(JSON.stringify(payload));
        for (let i = 0; i < 50; i++) {
          const found = inbox.find((m) => m.type === expectedType);
          if (found) return found;
          await Bun.sleep(10);
        }
        throw new Error(`Timed out waiting for ${expectedType}`);
      };

      // 1. Agent observes Lyra's (h1) starting room & valid commands
      const obs = await sendAndWait({ type: "OBSERVE", heroId: "h1" }, "STATE");
      expect(obs.heroId).toBe("h1");
      expect(Array.isArray(obs.room.commands)).toBe(true);

      // 2. Agent runs a raw Cypher query to locate the Exit Sanctum
      const cypherRes = await sendAndWait(
        { type: "CYPHER", cypher: "MATCH (z:Zone {isExit: true}) RETURN z.id AS id, z.x AS x, z.y AS y" },
        "CYPHER_RESULT"
      );
      expect(cypherRes.rows).toHaveLength(1);

      // 3. Agent executes a valid MOVE or TAKE command from its observed commands
      const runnableCmd = obs.room.commands.find((c: any) => !c.disabled);
      expect(runnableCmd).toBeDefined();

      const afterMove = await sendAndWait({ type: "COMMAND", command: runnableCmd }, "STATE");
      expect(afterMove.type).toBe("STATE");

      ws.close();
    } finally {
      server.stop(true);
    }
  });
});
