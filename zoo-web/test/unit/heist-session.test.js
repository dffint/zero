// test/unit/heist-session.test.js
import { describe, it, expect } from "bun:test";
import { HeistSession, calculateStars } from "../../src/core/heist-session.js";

describe("HeistSession & Par Move Calibration", () => {
  it("calculates 3 stars if moves <= par", () => {
    expect(calculateStars(5, 5)).toBe(3);
    expect(calculateStars(3, 5)).toBe(3);
  });

  it("calculates 2 stars if moves <= par + 3", () => {
    expect(calculateStars(6, 5)).toBe(2);
    expect(calculateStars(8, 5)).toBe(2);
  });

  it("calculates 1 star if moves > par + 3", () => {
    expect(calculateStars(9, 5)).toBe(1);
    expect(calculateStars(20, 5)).toBe(1);
  });

  it("tracks moves and turns properly", () => {
    const session = new HeistSession({ parMoves: 5 });
    expect(session.movesUsed).toBe(0);
    expect(session.turnCount).toBe(1);

    session.recordMove();
    session.recordMove();
    expect(session.movesUsed).toBe(2);
    expect(session.turnCount).toBe(3);

    session.reset();
    expect(session.movesUsed).toBe(0);
    expect(session.turnCount).toBe(1);
  });

  it("evaluates win conditions correctly", () => {
    const session = new HeistSession({ parMoves: 4 });
    const snapshot1 = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo", escaped: false } },
        { id: 2, labels: ["Animal"], props: { name: "Inky", escaped: true } }
      ]
    };
    const res1 = session.checkWin(snapshot1);
    expect(res1.totalAnimals).toBe(2);
    expect(res1.escapedCount).toBe(1);
    expect(res1.hasWon).toBe(false);

    const snapshot2 = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo", escaped: true } },
        { id: 2, labels: ["Animal"], props: { name: "Inky", escaped: true } }
      ]
    };
    const res2 = session.checkWin(snapshot2);
    expect(res2.escapedCount).toBe(2);
    expect(res2.hasWon).toBe(true);
    expect(res2.stars).toBe(3);
  });
});
