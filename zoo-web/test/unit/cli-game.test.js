// test/unit/cli-game.test.js
import { describe, it, expect, beforeAll } from "bun:test";
import { CliGame } from "../../src/cli/cli-game.js";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";

describe("CliGame Session & Execution Unit Tests", () => {
  let game;

  beforeAll(async () => {
    game = new CliGame({ levels: [level01, level02, level03], initialLevelId: 1 });
    await game.init();
  });

  it("loads Level 1 and provides map, status, and help", async () => {
    expect(game.level.id).toBe(1);
    expect(game.snapshot.nodes.length).toBeGreaterThan(0);

    const helpRes = await game.handleInput("help");
    expect(helpRes.output).toContain("COMMANDS");

    const statusRes = await game.handleInput("status");
    expect(statusRes.output).toContain("Inky");
    expect(statusRes.output).toContain("Milo");

    const mapRes = await game.handleInput("map");
    expect(mapRes.output).toContain("Touch Tank");
  });

  it("executes valid macro commands and mirrors Cypher statement", async () => {
    // 1. inky move plaza
    const res1 = await game.handleInput("inky move plaza");
    expect(res1.error).toBeUndefined();
    expect(res1.cypher).toContain("MATCH (a:Animal");
    expect(res1.output).toContain("[⚡ Cypher Executed]:");
    expect(game.heistSession.movesUsed).toBe(1);

    // 2. inky take keycard
    const res2 = await game.handleInput("inky take keycard");
    expect(res2.error).toBeUndefined();
    expect(res2.cypher).toContain("CARRIES");
    expect(game.heistSession.movesUsed).toBe(2);
  });

  it("executes raw Cypher inspection and prints ASCII table", async () => {
    const res = await game.handleInput("MATCH (a:Animal) RETURN a.name, a.trait");
    expect(res.isInspection).toBe(true);
    expect(res.output).toContain("a.name");
    expect(res.output).toContain("Inky");
    expect(res.output).toContain("Milo");
  });

  it("triggers the Legendary Zero-Day Breakout easter egg on Turn 1 root mutation", async () => {
    // Reset back to fresh Level 1
    await game.loadLevel(1);
    expect(game.heistSession.movesUsed).toBe(0);

    // Inject raw root Cypher to set all animals to escaped: true
    const res = await game.handleInput("MATCH (a:Animal) SET a.escaped = true");
    expect(res.zeroDay).toBe(true);
    expect(res.won).toBe(true);
    expect(res.output).toContain("ZERO-DAY HEIST DETECTED");
    expect(res.output).toContain("YOU ESCAPED THE ENTIRE SIMULATION!");
  });

  it("advances to Level 2 and provides verified hint steps", async () => {
    await game.loadLevel(2);
    expect(game.level.id).toBe(2);
    const hintRes = await game.handleInput("hint");
    expect(hintRes.output).toContain("Wall Safe");
  });
});
