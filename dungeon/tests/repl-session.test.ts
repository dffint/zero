// tests/repl-session.test.ts
import { describe, expect, test } from "bun:test";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { DungeonRepository } from "../src/db/queries";
import { DungeonBus } from "../src/bus";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { kernelToCypher, KernelService, ReplSession, parseDurationMs, parseSolveArgs } from "../src/kernel";
import { AgentBridge } from "../src/net/agent-bridge";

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

  test("AgentBridge handles :solve, :solve stop, and RUN_SCRIPT envelopes", async () => {
    const layout = generateDungeon("bridge-solve-01", 4);
    const cypher = `${dungeonToCypher(layout)}\n${kernelToCypher()}`;
    const driver = await RelateWasmDriver.create(cypher);
    const bus = new DungeonBus();
    const repo = new DungeonRepository(driver, bus);
    const bridge = new AgentBridge(repo, driver, bus);

    // 1. RUN_SCRIPT with multi-statement Cypher executes successfully
    const scriptMsg = JSON.stringify({
      type: "RUN_SCRIPT",
      script: `
        CREATE (:Macro {verb: ':custom_ping', usage: ':custom_ping', description: 'Ping', mode: 'CYPHER', cypher: 'RETURN 123 AS num'});
        CREATE (:Macro {verb: ':custom_pong', usage: ':custom_pong', description: 'Pong', mode: 'CYPHER', cypher: 'RETURN 456 AS num'});
      `,
    });
    const scriptRes = JSON.parse(await bridge.handleMessage(scriptMsg));
    expect(scriptRes.type).toBe("SCRIPT_EXECUTED");
    expect(scriptRes.ok).toBe(true);

    // 2. :solve start returns immediate background start confirmation
    const solveMsg = JSON.stringify({ type: "EXEC", input: ":solve" });
    const solveRes = JSON.parse(await bridge.handleMessage(solveMsg));
    expect(solveRes.ok).toBe(true);
    expect(solveRes.output).toContain("Autonomous swarm solver started");

    // 3. :solve stop halts the active solver
    const stopMsg = JSON.stringify({ type: "EXEC", input: ":solve stop" });
    const stopRes = JSON.parse(await bridge.handleMessage(stopMsg));
    expect(stopRes.ok).toBe(true);
    expect(stopRes.output).toBe("Autonomous swarm solver stopped.");

    // 4. :solve sync runs synchronously to completion
    const syncMsg = JSON.stringify({ type: "EXEC", input: ":solve sync" });
    const syncRes = JSON.parse(await bridge.handleMessage(syncMsg));
    expect(syncRes.ok).toBe(true);
    expect(syncRes.output).toContain("Swarm solver finished: All heroes escaped");
    expect(await repo.checkLevelEscaped()).toBe(true);

    // 5. :step inspect and configure speed
    const stepInspectRes = JSON.parse(await bridge.handleMessage(JSON.stringify({ type: "EXEC", input: ":step" })));
    expect(stepInspectRes.output).toContain("Current step delay: 150ms");

    const stepSetRes = JSON.parse(await bridge.handleMessage(JSON.stringify({ type: "EXEC", input: ":step 0.5" })));
    expect(stepSetRes.output).toContain("Step delay set to 500ms (0.5s per turn step)");

    // 6. :solve with --cypher and --expand telemetry
    const emittedSteps: string[] = [];
    bus.addEventListener("state-changed", (ev: any) => {
      if (ev.detail?.summary) emittedSteps.push(ev.detail.summary);
    });

    const cypherMsg = JSON.stringify({ type: "EXEC", input: ":solve --cypher --expand --step 0.2" });
    const cypherRes = JSON.parse(await bridge.handleMessage(cypherMsg));
    expect(cypherRes.output).toContain("Step delay: 200ms (0.2s)");
    expect(cypherRes.output).toContain("Mode: Cypher AST Expansion");
  });

  test("parseDurationMs & parseSolveArgs utility functions", () => {
    // Duration parser handles seconds, ms, and numbers
    expect(parseDurationMs("0.5")).toBe(500);
    expect(parseDurationMs("0.5s")).toBe(500);
    expect(parseDurationMs("2s")).toBe(2000);
    expect(parseDurationMs("250ms")).toBe(250);
    expect(parseDurationMs("250")).toBe(250);
    expect(parseDurationMs(0.2)).toBe(200);
    expect(parseDurationMs("fast")).toBe(0);
    expect(parseDurationMs(0)).toBe(0);

    // Solve args parser
    const args1 = parseSolveArgs("--cypher --expand --step 0.5");
    expect(args1.showCypher).toBe(true);
    expect(args1.expandCypher).toBe(true);
    expect(args1.stepDelayMs).toBe(500);

    const args2 = parseSolveArgs("stop");
    expect(args2.action).toBe("stop");

    const args3 = parseSolveArgs("fast --cypher");
    expect(args3.stepDelayMs).toBe(0);
    expect(args3.showCypher).toBe(true);
    expect(args3.expandCypher).toBe(false);
  });
});
