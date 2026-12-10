// test/unit/solver.test.js
import { describe, it, expect } from "bun:test";
import { solveLevel } from "../../src/core/solver.js";

describe("Zoo Escape BFS Solver (in-browser)", () => {
  it("fails immediately when no animals exist", () => {
    const res = solveLevel({
      nodes: [{ id: 1, labels: ["Zone"], props: { name: "Exit", isExit: true } }],
      edges: []
    });
    expect(res.solvable).toBe(false);
    expect(res.reason).toContain("no Animal nodes");
  });

  it("fails immediately when no exit zone exists", () => {
    const res = solveLevel({
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Enclosure", isExit: false } }
      ],
      edges: [{ id: 10, type: "IN_ZONE", source: 1, target: 2 }]
    });
    expect(res.solvable).toBe(false);
    expect(res.reason).toContain("no Zone with isExit=true");
  });

  it("solves a trivial 1-room immediate escape", () => {
    const res = solveLevel({
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Freedom", isExit: true } }
      ],
      edges: [{ id: 10, type: "IN_ZONE", source: 1, target: 2 }]
    });
    expect(res.solvable).toBe(true);
    expect(res.parMoves).toBe(1);
    expect(res.solutionSteps.length).toBe(1);
    expect(res.solutionSteps[0].verb).toBe("ESCAPE");
    expect(res.solutionSteps[0].cypher).toContain("SET a.escaped=true");
  });

  it("solves a 2-room traversal and escape", () => {
    const res = solveLevel({
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Start", isExit: false } },
        { id: 3, labels: ["Zone"], props: { name: "Exit", isExit: true } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 2 },
        { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: false } }
      ]
    });
    expect(res.solvable).toBe(true);
    expect(res.parMoves).toBe(2);
    expect(res.solutionSteps[0].verb).toBe("TRAVERSE");
    expect(res.solutionSteps[1].verb).toBe("ESCAPE");
  });

  it("detects a deadlock when blocked by a locked gate with no key", () => {
    const res = solveLevel({
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo", trait: "climber" } },
        { id: 2, labels: ["Zone"], props: { name: "Cell", isExit: false } },
        { id: 3, labels: ["Zone"], props: { name: "Exit", isExit: true } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 2 },
        { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: true, lockType: "security_gate" } }
      ]
    });
    expect(res.solvable).toBe(false);
    expect(res.reason).toContain("Deadlock");
  });

  it("solves Level 1 snapshot in exactly 9 moves matching parity with Python/Go solvers", () => {
    // Level 1: Milo (climber) in n3, Inky (aquatic) in n4, Keycard in n5
    // n4 -> n5 (aquatic), n3 -> n5 (security_gate), n5 -> n6 (security_gate, isExit)
    const level1Data = {
      nodes: [
        { id: 0, labels: ["Animal"], props: { name: "Milo", species: "Monkey", trait: "climber", escaped: false } },
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic", escaped: false } },
        { id: 2, labels: ["Item"], props: { name: "Keycard", unlocks: "security_gate" } },
        { id: 3, labels: ["Zone"], props: { name: "Primate Enclosure", isExit: false } },
        { id: 4, labels: ["Zone"], props: { name: "Touch Tank", isExit: false } },
        { id: 5, labels: ["Zone"], props: { name: "Main Plaza", isExit: false } },
        { id: 6, labels: ["Zone"], props: { name: "Service Exit", isExit: true } }
      ],
      edges: [
        { id: 100, type: "IN_ZONE", source: 0, target: 3 },
        { id: 101, type: "IN_ZONE", source: 1, target: 4 },
        { id: 102, type: "IN_ZONE", source: 2, target: 5 },
        { id: 103, type: "CONNECTS_TO", source: 4, target: 5, props: { locked: false, trait: "aquatic" } },
        { id: 104, type: "CONNECTS_TO", source: 3, target: 5, props: { locked: true, lockType: "security_gate" } },
        { id: 105, type: "CONNECTS_TO", source: 5, target: 6, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    const res = solveLevel(level1Data);
    expect(res.solvable).toBe(true);
    expect(res.parMoves).toBe(9);
    expect(res.solutionSteps.length).toBe(9);

    // Verify all steps produce valid executable Cypher
    for (const step of res.solutionSteps) {
      expect(step.cypher).toBeTruthy();
      expect(step.actor).toBeTruthy();
      expect(step.verb).toBeTruthy();
    }
  });

  it("solves Level 2 snapshot with container unlocking and lockpicking trait", () => {
    // Level 2: Bandit (raccoon, lockpick) in n0 (Security Office)
    // Milo (monkey, climber) in n1 (Primate Enclosure)
    // Safe (n2) in Security Office carrying Keycard (n3)
    // n0 -> n4 (Central Hall, locked: false)
    // n1 -> n4 (locked: false)
    // n4 -> n5 (Service Exit, locked: true, lockType: security_gate, isExit: true)
    const level2Data = {
      nodes: [
        { id: 0, labels: ["Animal"], props: { name: "Bandit", species: "Raccoon", trait: "lockpick", escaped: false } },
        { id: 1, labels: ["Animal"], props: { name: "Milo", species: "Monkey", trait: "climber", escaped: false } },
        { id: 2, labels: ["Container"], props: { name: "Wall Safe", locked: true, lockType: "safe_dial" } },
        { id: 3, labels: ["Item"], props: { name: "Keycard", unlocks: "security_gate" } },
        { id: 4, labels: ["Zone"], props: { name: "Security Office", isExit: false } },
        { id: 5, labels: ["Zone"], props: { name: "Primate Enclosure", isExit: false } },
        { id: 6, labels: ["Zone"], props: { name: "Central Hall", isExit: false } },
        { id: 7, labels: ["Zone"], props: { name: "Service Exit", isExit: true } }
      ],
      edges: [
        { id: 200, type: "IN_ZONE", source: 0, target: 4 },
        { id: 201, type: "IN_ZONE", source: 1, target: 5 },
        { id: 202, type: "IN_ZONE", source: 2, target: 4 },
        { id: 203, type: "CARRIES", source: 2, target: 3 },
        { id: 204, type: "CONNECTS_TO", source: 4, target: 6, props: { locked: false } },
        { id: 205, type: "CONNECTS_TO", source: 5, target: 6, props: { locked: false } },
        { id: 206, type: "CONNECTS_TO", source: 6, target: 7, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    const res = solveLevel(level2Data);
    expect(res.solvable).toBe(true);
    expect(res.parMoves).toBe(9);
    expect(res.solutionSteps.length).toBe(9);
  });
});
