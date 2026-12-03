// test/unit/ascii-renderer.test.js
import { describe, it, expect } from "bun:test";
import {
  renderSquadHud,
  renderCypherCard,
  renderTable,
  renderZeroDayBanner,
  renderVictoryBanner,
  renderHelp,
  renderMap,
  stripAnsi
} from "../../src/cli/ascii-renderer.js";
import level01 from "../../levels/level-01.json";

describe("ASCII & Terminal Renderer Unit Tests", () => {
  const mockSnapshot = {
    nodes: [
      { id: 1, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "climber", escaped: false } },
      { id: 2, labels: ["Animal"], props: { name: "Inky", emoji: "🐙", trait: "aquatic", escaped: true } },
      { id: 3, labels: ["Item"], props: { name: "Keycard", emoji: "🪪", unlocks: "security_gate" } },
      { id: 4, labels: ["Zone"], props: { name: "Primate Enclosure", emoji: "🌿", isExit: false, gx: 3, gy: 2 } },
      { id: 5, labels: ["Zone"], props: { name: "Service Exit", emoji: "🚪", isExit: true, gx: 13, gy: 5 } }
    ],
    edges: [
      { id: 10, type: "IN_ZONE", source: 1, target: 4 },
      { id: 11, type: "CARRIES", source: 1, target: 3 },
      { id: 12, type: "IN_ZONE", source: 2, target: 5 },
      { id: 13, type: "CONNECTS_TO", source: 4, target: 5, props: { locked: true, gateId: "gate1" } }
    ]
  };

  const mockSession = {
    movesUsed: 2,
    parMoves: 9,
    getStars: () => 3
  };

  it("renders Squad HUD with traits, locations, and inventory", () => {
    const text = stripAnsi(renderSquadHud(mockSnapshot, mockSession));
    expect(text).toContain("Milo");
    expect(text).toContain("[climber]");
    expect(text).toContain("Primate Enclosure");
    expect(text).toContain("Keycard");
    expect(text).toContain("Inky");
    expect(text).toContain("[aquatic]");
    expect(text).toContain("ESCAPED");
    expect(text).toContain("Par: 9");
    expect(text).toContain("Moves: 2/9");
    expect(text).toContain("⭐⭐⭐");
  });

  it("renders Cypher query execution card", () => {
    const cypher = "MATCH (a:Animal {name: 'Milo'}) SET a.escaped = true";
    const card = stripAnsi(renderCypherCard(cypher));
    expect(card).toContain("[⚡ Cypher Executed]:");
    expect(card).toContain("MATCH (a:Animal {name: 'Milo'}) SET a.escaped = true");
  });

  it("renders ASCII Table for Cypher query results", () => {
    const data = {
      columns: ["a.name", "a.species"],
      rows: [
        ["Milo", "Monkey"],
        ["Inky", "Octopus"]
      ]
    };
    const table = stripAnsi(renderTable(data));
    expect(table).toContain("a.name");
    expect(table).toContain("a.species");
    expect(table).toContain("Milo");
    expect(table).toContain("Monkey");
    expect(table).toContain("Inky");
    expect(table).toContain("Octopus");
    expect(table).toContain("┌");
    expect(table).toContain("└");
  });

  it("renders Zero-Day Heist Easter Egg Banner", () => {
    const banner = stripAnsi(renderZeroDayBanner(1, 9));
    expect(banner).toContain("ZERO-DAY HEIST DETECTED");
    expect(banner).toContain("YOU ESCAPED THE ENTIRE SIMULATION!");
    expect(banner).toContain("Moves: 1");
    expect(banner).toContain("Par: 9");
    expect(banner).toContain("CYPHER ROOT ACCESS GRANTED");
  });

  it("renders Victory Banner with star rating", () => {
    const banner = stripAnsi(renderVictoryBanner(3, 8, 9));
    expect(banner).toContain("HEIST SUCCESSFUL!");
    expect(banner).toContain("Moves Used: 8");
    expect(banner).toContain("Par: 9");
    expect(banner).toContain("⭐⭐⭐");
  });

  it("renders Help cheatsheet", () => {
    const help = stripAnsi(renderHelp());
    expect(help).toContain("COMMANDS");
    expect(help).toContain("<animal> move <zone>");
    expect(help).toContain("<animal> take <item>");
    expect(help).toContain("<animal> crack <container>");
    expect(help).toContain("<animal> unlock <gate>");
    expect(help).toContain("<animal> trade <item> <partner>");
    expect(help).toContain("<animal> drop <item>");
    expect(help).toContain("<animal> escape");
    expect(help).toContain("cypher <statement>");
  });

  it("renders ASCII Map for Level 1", () => {
    const map = stripAnsi(renderMap(mockSnapshot, level01));
    expect(map).toContain("Primate Enclosure");
    expect(map).toContain("Service Exit");
    expect(map).toContain("EXIT");
  });
});
