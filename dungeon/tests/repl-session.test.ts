// tests/repl-session.test.ts
import { describe, expect, test } from "bun:test";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { DungeonRepository } from "../src/db/queries";
import { DungeonBus } from "../src/bus";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { kernelToCypher, KernelService, ReplSession } from "../src/kernel";

describe("ReplSession Domain Subsystem", () => {
  test("handles local hero switching and macro dispatch", async () => {
    const layout = generateDungeon("repl-test-01", 6);
    const cypher = `${dungeonToCypher(layout)}\n${kernelToCypher()}`;
    const driver = await RelateWasmDriver.create(cypher);
    const bus = new DungeonBus();
    const repo = new DungeonRepository(driver, bus);

    let activeHero = "h0";
    const session = new ReplSession({
      mode: "local",
      getActiveHeroId: () => activeHero,
      setActiveHeroId: (id) => {
        activeHero = id;
      },
      driver,
      repo,
      bus,
    });

    // 1. Hero switching
    const res1 = await session.execute(":use h1");
    expect(res1.ok).toBe(true);
    expect(res1.type).toBe("HERO_SWITCH");
    expect(activeHero).toBe("h1");

    const res2 = await session.execute(":h0");
    expect(res2.ok).toBe(true);
    expect(res2.type).toBe("HERO_SWITCH");
    expect(activeHero).toBe("h0");

    // 2. Help query
    const resHelp = await session.execute(":help :move");
    expect(resHelp.ok).toBe(true);
    expect(resHelp.output).toContain(":move");

    // 3. Observe macro
    const resObs = await session.execute(":obs");
    expect(resObs.ok).toBe(true);
    expect(resObs.type).toBe("STATE");
    expect(resObs.data?.zone).toBeDefined();

    // 4. Raw Cypher
    const resCypher = await session.execute("MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id");
    expect(resCypher.ok).toBe(true);
    expect(resCypher.type).toBe("CYPHER_RESULT");
    expect(resCypher.data?.length).toBeGreaterThan(0);
  });

  test("handles remote mode via EXEC in 1 round trip", async () => {
    let activeHero = "h1";
    const sentEnvelopes: any[] = [];

    const mockSendEnvelope = async (payload: Record<string, unknown>) => {
      sentEnvelopes.push(payload);
      if (payload.type === "EXEC") {
        return {
          ok: true,
          type: "COMMAND_EXECUTED",
          output: `Mock executed ${payload.input} for ${payload.actorId}`,
          data: { success: true },
        };
      }
      if (payload.type === "CYPHER") {
        return {
          type: "CYPHER_RESULT",
          rows: [{ count: 42 }],
        };
      }
      return { type: "UNKNOWN" };
    };

    const session = new ReplSession({
      mode: "remote",
      getActiveHeroId: () => activeHero,
      setActiveHeroId: (id) => {
        activeHero = id;
      },
      sendEnvelope: mockSendEnvelope,
    });

    // Macro execution: single round-trip EXEC
    const resMacro = await session.execute(":move z2");
    expect(resMacro.ok).toBe(true);
    expect(resMacro.output).toBe("Mock executed :move z2 for h1");
    expect(sentEnvelopes).toHaveLength(1);
    expect(sentEnvelopes[0]).toEqual({
      type: "EXEC",
      input: ":move z2",
      actorId: "h1",
    });

    // Raw Cypher execution
    const resCypher = await session.execute("MATCH (z:Zone) RETURN count(z)");
    expect(resCypher.ok).toBe(true);
    expect(resCypher.data).toEqual([{ count: 42 }]);
    expect(sentEnvelopes).toHaveLength(2);
    expect(sentEnvelopes[1]).toEqual({
      type: "CYPHER",
      cypher: "MATCH (z:Zone) RETURN count(z)",
    });
  });
});
