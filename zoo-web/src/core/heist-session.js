// src/core/heist-session.js

/**
 * Calculates 1 to 3 stars based on moves used vs par moves.
 *
 * @param {number} movesUsed
 * @param {number} parMoves
 * @returns {number} 1, 2, or 3 stars
 */
export function calculateStars(movesUsed, parMoves) {
  if (movesUsed <= parMoves) return 3;
  if (movesUsed <= parMoves + 3) return 2;
  return 1;
}

/**
 * Manages turn counting, move tracking, par rating, and win condition evaluation.
 */
export class HeistSession {
  constructor({ level = null, parMoves = 0 } = {}) {
    this.level = level;
    this.parMoves = parMoves || level?.parMoves || 0;
    this.turnCount = 1;
    this.movesUsed = 0;
  }

  recordMove() {
    this.movesUsed++;
    this.turnCount++;
    return this.movesUsed;
  }

  reset(level = this.level) {
    this.level = level;
    this.parMoves = level?.parMoves || 0;
    this.turnCount = 1;
    this.movesUsed = 0;
  }

  getStars() {
    return calculateStars(this.movesUsed, this.parMoves);
  }

  checkWin(latestSnapshot) {
    const nodes = latestSnapshot?.nodes || [];
    const animals = nodes.filter((n) => {
      const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
      return lbls.includes("Animal");
    });
    const totalAnimals = animals.length;
    const escapedCount = animals.filter((a) => a.props?.escaped).length;
    const hasWon = totalAnimals > 0 && escapedCount === totalAnimals;

    return {
      totalAnimals,
      escapedCount,
      hasWon,
      stars: this.getStars()
    };
  }
}
