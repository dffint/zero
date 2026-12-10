import { segmentsIntersect, pointToSegmentPush } from "./edge-geometry.js";

export const DEFAULT_PHYSICS_CONFIG = {
  minNodeDist: 215,
  repulsionForce: 0.16,
  centerGravity: 0.003,
  springLengthDefault: 225,
  springLengthInZone: 95,
  springLengthCarries: 85,
  springStrength: 0.025,
  crossingPush: 1.8,
  nodeToEdgeDist: 85,
  damping: 0.82,
  maxVel: 7.0,
  margin: 60,
  alphaDecay: 0.985,
  minAlpha: 0.015
};

/**
 * Pure physics simulation step for graph layout.
 * Evaluates node repulsion, edge spring tension, edge crossing untangling,
 * node-to-edge clearance, and viewport bounding.
 *
 * @param {Object} params
 * @param {Array} params.nodes Array of node objects { id, x, y, vx, vy, radius }
 * @param {Array} params.edges Array of edge objects { source, target, type }
 * @param {Map} params.nodeMap Map from nodeId to node object
 * @param {number} params.width Viewport width in pixels
 * @param {number} params.height Viewport height in pixels
 * @param {number} params.alpha Current simulation temperature (0..1)
 * @param {Object|null} params.draggedNode Currently dragged node, if any
 * @param {Object} [params.config] Optional configuration overrides
 * @returns {number} Updated alpha temperature
 */
export function stepPhysicsSimulation({
  nodes = [],
  edges = [],
  nodeMap = new Map(),
  width,
  height,
  alpha = 1.0,
  draggedNode = null,
  config = DEFAULT_PHYSICS_CONFIG
}) {
  if (!width || !height || nodes.length === 0) return alpha;

  let currentAlpha = alpha;
  if (!draggedNode) {
    currentAlpha *= config.alphaDecay;
    if (currentAlpha < config.minAlpha) return currentAlpha;
  }

  const centerX = width / 2;
  const centerY = height / 2;

  // 1. Node-to-node Coulomb repulsion + center gravity
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    a.vx += (centerX - a.x) * config.centerGravity * currentAlpha;
    a.vy += (centerY - a.y) * config.centerGravity * currentAlpha;

    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const dx = b.x - a.x || 0.1;
      const dy = b.y - a.y || 0.1;
      const dist = Math.hypot(dx, dy);

      if (dist < config.minNodeDist) {
        const force = ((config.minNodeDist - dist) / dist) * config.repulsionForce * currentAlpha;
        a.vx -= dx * force;
        a.vy -= dy * force;
        b.vx += dx * force;
        b.vy += dy * force;
      }
    }
  }

  // 2. Spring attraction along edges (differentiated by semantic hierarchy)
  for (const edge of edges) {
    const s = nodeMap.get(edge.source);
    const t = nodeMap.get(edge.target);
    if (!s || !t) continue;

    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.hypot(dx, dy) || 1;

    // Cluster IN_ZONE and CARRIES tighter to their zone/carrier
    let targetLength = config.springLengthDefault;
    if (edge.type === "IN_ZONE") targetLength = config.springLengthInZone;
    else if (edge.type === "CARRIES") targetLength = config.springLengthCarries;
    else if (edge.type === "WANTS") targetLength = config.springLengthCarries + 20;

    const spring = ((dist - targetLength) / dist) * config.springStrength * currentAlpha;
    s.vx += dx * spring;
    s.vy += dy * spring;
    t.vx -= dx * spring;
    t.vy -= dy * spring;
  }

  // 3. Edge-to-edge crossing repulsion (untangles crossed lines)
  for (let i = 0; i < edges.length; i++) {
    const e1 = edges[i];
    const a = nodeMap.get(e1.source);
    const b = nodeMap.get(e1.target);
    if (!a || !b) continue;

    for (let j = i + 1; j < edges.length; j++) {
      const e2 = edges[j];
      if (
        e1.source === e2.source ||
        e1.source === e2.target ||
        e1.target === e2.source ||
        e1.target === e2.target
      ) {
        continue;
      }

      const c = nodeMap.get(e2.source);
      const d = nodeMap.get(e2.target);
      if (!c || !d) continue;

      if (segmentsIntersect(a, b, c, d)) {
        const mid1X = (a.x + b.x) / 2;
        const mid1Y = (a.y + b.y) / 2;
        const mid2X = (c.x + d.x) / 2;
        const mid2Y = (c.y + d.y) / 2;

        let dx = mid1X - mid2X;
        let dy = mid1Y - mid2Y;
        const dist = Math.hypot(dx, dy) || 1;
        dx /= dist;
        dy /= dist;

        const push = config.crossingPush * currentAlpha;
        a.vx += dx * push;
        a.vy += dy * push;
        b.vx += dx * push;
        b.vy += dy * push;
        c.vx -= dx * push;
        c.vy -= dy * push;
        d.vx -= dx * push;
        d.vy -= dy * push;
      }
    }
  }

  // 4. Node-to-edge repulsion (prevents nodes drifting over unrelated arrow lines)
  for (const edge of edges) {
    const a = nodeMap.get(edge.source);
    const b = nodeMap.get(edge.target);
    if (!a || !b) continue;

    for (const n of nodes) {
      if (n === a || n === b) continue;
      const push = pointToSegmentPush(n, a, b, config.nodeToEdgeDist, currentAlpha);
      if (push) {
        n.vx += push.fx;
        n.vy += push.fy;
        a.vx -= push.fx * 0.3;
        a.vy -= push.fy * 0.3;
        b.vx -= push.fx * 0.3;
        b.vy -= push.fy * 0.3;
      }
    }
  }

  // 5. Dampening, velocity clamping, and boundary cushion
  for (const n of nodes) {
    if (n === draggedNode) continue;

    n.vx *= config.damping;
    n.vy *= config.damping;

    if (n.x < config.margin) n.vx += (config.margin - n.x) * 0.08;
    if (n.x > width - config.margin) n.vx -= (n.x - (width - config.margin)) * 0.08;
    if (n.y < config.margin) n.vy += (config.margin - n.y) * 0.08;
    if (n.y > height - config.margin) n.vy -= (n.y - (height - config.margin)) * 0.08;

    // Corner HUD cushions: prevent nodes from settling beneath the bottom-left stats badge or bottom-right legend
    const badgeW = 190;
    const badgeH = 64;
    if (n.x < badgeW && n.y > height - badgeH) {
      n.vx += (badgeW - n.x) * 0.12;
      n.vy -= (n.y - (height - badgeH)) * 0.15;
    }

    const legendW = 350;
    const legendH = 64;
    if (n.x > width - legendW && n.y > height - legendH) {
      n.vx -= (n.x - (width - legendW)) * 0.12;
      n.vy -= (n.y - (height - legendH)) * 0.15;
    }

    const speed = Math.hypot(n.vx, n.vy);
    if (speed > config.maxVel) {
      n.vx = (n.vx / speed) * config.maxVel;
      n.vy = (n.vy / speed) * config.maxVel;
    }

    n.x = Math.max(36, Math.min(width - 36, n.x + n.vx));
    n.y = Math.max(36, Math.min(height - 44, n.y + n.vy));
  }

  return currentAlpha;
}
