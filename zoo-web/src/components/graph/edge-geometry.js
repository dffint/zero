/**
 * Geometry and schema inference utilities for Graph X-Ray.
 */

/**
 * Returns the Euclidean distance from point p to line segment a-b.
 */
export function pointToSegmentDistance(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);

  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const projX = a.x + t * abx;
  const projY = a.y + t * aby;
  return Math.hypot(p.x - projX, p.y - projY);
}

/**
 * Evaluates a quadratic Bezier curve at parameter t in [0, 1].
 */
export function getQuadBezierPoint(p0, p1, p2, t) {
  const oneMinusT = 1 - t;
  const x = oneMinusT * oneMinusT * p0.x + 2 * oneMinusT * t * p1.x + t * t * p2.x;
  const y = oneMinusT * oneMinusT * p0.y + 2 * oneMinusT * t * p1.y + t * t * p2.y;
  return { x, y };
}

/**
 * Computes approximate distance from point p to a quadratic Bezier curve (p0, p1, p2)
 * by sampling 16 intervals along the curve.
 */
export function distanceToQuadBezier(p, p0, p1, p2, samples = 16) {
  let minDist = Infinity;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const pt = getQuadBezierPoint(p0, p1, p2, t);
    const d = Math.hypot(p.x - pt.x, p.y - pt.y);
    if (d < minDist) {
      minDist = d;
    }
  }
  return minDist;
}

/**
 * Checks if segment a-b intersects segment c-d.
 */
export function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (
    ccw(a, c, d) !== ccw(b, c, d) &&
    ccw(a, b, c) !== ccw(a, b, d)
  );
}

/**
 * Calculate physics push vector between point p and segment a-b within minClearance.
 */
export function pointToSegmentPush(p, a, b, minClearance, alpha = 1.0) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby || 1;
  const t = Math.max(0.1, Math.min(0.9, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));

  const closestX = a.x + t * abx;
  const closestY = a.y + t * aby;
  const dx = p.x - closestX;
  const dy = p.y - closestY;
  const dist = Math.hypot(dx, dy);

  if (dist < minClearance) {
    const strength = ((minClearance - dist) / minClearance) * 0.9 * alpha;
    const nx = dist > 0.01 ? dx / dist : 0;
    const ny = dist > 0.01 ? dy / dist : -1;
    return { fx: nx * strength, fy: ny * strength };
  }
  return null;
}

/**
 * Infers relationship type between source and target node based on schema invariants.
 *
 * Rules:
 * - Zone -> Zone: CONNECTS_TO
 * - Entity (Animal | Guard | Item) -> Zone: IN_ZONE
 * - Item -> Animal: CARRIES
 * - Animal -> Animal: ALLIED_WITH
 * - Animal -> Item: AMBIGUOUS (CARRIES or WANTS)
 *
 * @param {object} sNode - Source node
 * @param {object} tNode - Target node
 * @returns {{ type: string, options?: string[] } | null}
 */
export function inferRelationship(sNode, tNode) {
  if (!sNode || !tNode || sNode.id === tNode.id) return null;

  const sLabel = sNode.label;
  const tLabel = tNode.label;

  // Zone -> Zone
  if (sLabel === "Zone" && tLabel === "Zone") {
    return { type: "CONNECTS_TO" };
  }

  // Any Entity -> Zone
  if ((sLabel === "Animal" || sLabel === "Guard" || sLabel === "Container" || sLabel === "Item") && tLabel === "Zone") {
    return { type: "IN_ZONE" };
  }

  // Zone -> Entity (invert to Entity -> Zone)
  if (sLabel === "Zone" && (tLabel === "Animal" || tLabel === "Guard" || tLabel === "Container" || tLabel === "Item")) {
    return { type: "IN_ZONE", reverse: true };
  }

  // Container -> Item (Container carries Item)
  if (sLabel === "Container" && tLabel === "Item") {
    return { type: "CARRIES" };
  }

  // Item -> Animal / Guard / Container (Carrier carries Item)
  if (sLabel === "Item" && (tLabel === "Animal" || tLabel === "Guard" || tLabel === "Container")) {
    return { type: "CARRIES", reverse: true };
  }

  // Animal -> Animal (Squad alliance)
  if (sLabel === "Animal" && tLabel === "Animal") {
    return { type: "ALLIED_WITH" };
  }

  // Animal -> Item (Ambiguous: could be CARRIES or WANTS)
  if (sLabel === "Animal" && tLabel === "Item") {
    return { type: "AMBIGUOUS_ANIMAL_ITEM", options: ["CARRIES", "WANTS"] };
  }

  return { type: "CONNECTS_TO" };
}
