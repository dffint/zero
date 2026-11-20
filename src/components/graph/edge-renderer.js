/**
 * Visual encoding and canvas drawing routines for Graph X-Ray edges.
 */
import {
  pointToSegmentDistance,
  getQuadBezierPoint,
  distanceToQuadBezier
} from "./edge-geometry.js";

export const EDGE_STYLES = {
  IN_ZONE: { stroke: "#38bdf8", width: 1.5, dash: [], arrow: true },
  CARRIES: { stroke: "#10b981", width: 2.5, dash: [], arrow: true },
  WANTS: { stroke: "#f43f5e", width: 2.5, dash: [6, 4], arrow: true, glyph: "💭" },
  ALLIED_WITH: { stroke: "#c084fc", width: 2.0, dash: [4, 4], arrow: false, glyph: "🤝" },
  CONNECTS_TO: { stroke: "#64748b", width: 2.0, dash: [], arrow: true }
};

/**
 * Returns rendering style for CONNECTS_TO edge based on properties.
 */
export function getConnectsToStyle(edge) {
  const p = edge.props || {};
  if (p.locked) {
    return { stroke: "#eab308", width: 3.0, dash: [], icon: "🔒" };
  }
  if (p.trait === "climber") {
    return { stroke: "#a855f7", width: 2.5, dash: [4, 4], icon: "🪜" };
  }
  if (p.trait === "aquatic") {
    return { stroke: "#0284c7", width: 2.5, dash: [], icon: "🕳️" };
  }
  return { stroke: "#64748b", width: 2.0, dash: [], icon: p.icon || "" };
}

/**
 * Generates Cypher syntax tooltip string for an edge.
 */
export function buildEdgeTooltip(edge, sNode, tNode) {
  if (!edge || !sNode || !tNode) return "";
  const sLabel = sNode.label || "Node";
  const tLabel = tNode.label || "Node";
  const sName = sNode.name || sNode.id;
  const tName = tNode.name || tNode.id;

  const props = edge.props || {};
  const propPairs = Object.entries(props)
    .filter(([k, v]) => v !== undefined && v !== null && v !== false && k !== "id")
    .map(([k, v]) => `${k}:${typeof v === "string" ? `"${v}"` : v}`);

  const propStr = propPairs.length > 0 ? ` {${propPairs.join(", ")}}` : "";
  return `(:${sLabel} {name:"${sName}"})-[:${edge.type}${propStr}]->(:${tLabel} {name:"${tName}"})`;
}

/**
 * Formats a clean, multi-line ASCII Cypher snippet for display in Inspector.
 */
export function formatMultiLineEdgeCypher(edge, sNode, tNode) {
  if (!edge || !sNode || !tNode) return "";
  const sLabel = sNode.label || "Node";
  const tLabel = tNode.label || "Node";
  const sName = sNode.name || sNode.id;
  const tName = tNode.name || tNode.id;

  const props = edge.props || {};
  const propPairs = Object.entries(props)
    .filter(([k, v]) => v !== undefined && v !== null && v !== false && k !== "id")
    .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${v}"` : v}`);

  const propStr = propPairs.length > 0 ? ` {${propPairs.join(", ")}}` : "";
  return `(:${sLabel} {name: "${sName}"})\n  -[:${edge.type}${propStr}]->\n(:${tLabel} {name: "${tName}"})`;
}

/**
 * Builds an executable openCypher MATCH query for REPL execution.
 */
export function buildEdgeMatchQuery(edge, sNode, tNode) {
  if (!edge || !sNode || !tNode) return "";
  const sLabel = sNode.label || "Node";
  const tLabel = tNode.label || "Node";
  const sName = sNode.name || sNode.id;
  const tName = tNode.name || tNode.id;

  return `MATCH (s:${sLabel} {name: "${sName}"})-[r:${edge.type}]->(t:${tLabel} {name: "${tName}"}) RETURN s, r, t;`;
}

/**
 * Evaluates whether two opposing edges between same nodes are symmetric.
 */
export function areEdgesSymmetric(edgeA, edgeB) {
  if (!edgeA || !edgeB) return false;
  if (edgeA.type !== edgeB.type) return false;
  const pA = edgeA.props || {};
  const pB = edgeB.props || {};
  return (
    pA.locked === pB.locked &&
    pA.mechanism === pB.mechanism &&
    pA.trait === pB.trait &&
    pA.icon === pB.icon
  );
}

/**
 * Classifies edges into:
 * - single straight edges
 * - symmetric bidirectional straight edges
 * - asymmetric opposing curved pairs (each curved outward)
 */
export function analyzeEdgeLayout(edges, nodeMap) {
  const processed = new Set();
  const layoutItems = [];

  for (const edge of edges) {
    if (processed.has(edge.id)) continue;
    const s = nodeMap.get(edge.source);
    const t = nodeMap.get(edge.target);
    if (!s || !t) continue;

    // Look for opposing edge
    const reverseEdge = edges.find(
      (other) =>
        other.id !== edge.id &&
        !processed.has(other.id) &&
        other.source === edge.target &&
        other.target === edge.source
    );

    if (reverseEdge) {
      // Opposing edge exists: render as dual curved rails so each direction is individually selectable and editable
      processed.add(edge.id);
      processed.add(reverseEdge.id);
      layoutItems.push({
        kind: "curved_pair",
        edgeA: edge,
        edgeB: reverseEdge,
        s,
        t
      });
    } else {
      // Single directed edge
      processed.add(edge.id);
      layoutItems.push({
        kind: "single",
        edge,
        s,
        t
      });
    }
  }

  return layoutItems;
}

/**
 * Finds edge under mouse position with tolerance.
 */
export function findEdgeAtPosition(pos, edges, nodeMap, tolerance = 14) {
  const layoutItems = analyzeEdgeLayout(edges, nodeMap);

  for (const item of layoutItems) {
    if (item.kind === "single") {
      const d = pointToSegmentDistance(pos, item.s, item.t);
      if (d <= tolerance) return item.edge;
    } else if (item.kind === "curved_pair" || item.kind === "curved_asymmetric") {
      const { s, t, edgeA, edgeB } = item;
      const angle = Math.atan2(t.y - s.y, t.x - s.x);
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      const midX = (s.x + t.x) / 2;
      const midY = (s.y + t.y) / 2;
      const offset = 34;

      // Curve A (curves along +perp: s -> t)
      const ctrlA = { x: midX + perpX * offset, y: midY + perpY * offset };
      const distA = distanceToQuadBezier(pos, s, ctrlA, t);
      if (distA <= tolerance) return edgeA;

      // Curve B (curves along -perp: t -> s)
      const ctrlB = { x: midX - perpX * offset, y: midY - perpY * offset };
      const distB = distanceToQuadBezier(pos, t, ctrlB, s);
      if (distB <= tolerance) return edgeB;
    }
  }

  return null;
}

/**
 * Draws arrow head on canvas context.
 */
function drawArrowHead(ctx, fromX, fromY, toX, toY, color, size = 10) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - size * Math.cos(angle - 0.35), toY - size * Math.sin(angle - 0.35));
  ctx.lineTo(toX - size * Math.cos(angle + 0.35), toY - size * Math.sin(angle + 0.35));
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders all graph edges with dual-channel visual encoding and end-anchored portal badges.
 */
export function drawGraphEdges(ctx, edges, nodeMap, selectedEdge, hoveredEdge) {
  const layoutItems = analyzeEdgeLayout(edges, nodeMap);

  for (const item of layoutItems) {
    if (item.kind === "single") {
      drawStraightEdge(ctx, item.edge, item.s, item.t, selectedEdge, hoveredEdge);
    } else if (item.kind === "curved_pair" || item.kind === "curved_asymmetric") {
      drawAsymmetricCurvedPair(ctx, item.edgeA, item.edgeB, item.s, item.t, selectedEdge, hoveredEdge);
    }
  }
}

/**
 * Draws a straight directed edge.
 */
function drawStraightEdge(ctx, edge, s, t, selectedEdge, hoveredEdge) {
  const isSelected = selectedEdge && selectedEdge.id === edge.id;
  const isHovered = hoveredEdge && hoveredEdge.id === edge.id;

  let style = EDGE_STYLES[edge.type] || EDGE_STYLES.CONNECTS_TO;
  let icon = "";
  if (edge.type === "CONNECTS_TO") {
    const connStyle = getConnectsToStyle(edge);
    style = { ...style, stroke: connStyle.stroke, width: connStyle.width, dash: connStyle.dash };
    icon = connStyle.icon;
  } else if (style.glyph) {
    icon = style.glyph;
  }

  const rS = s.radius || 24;
  const rT = t.radius || 24;
  const angle = Math.atan2(t.y - s.y, t.x - s.x);

  const startX = s.x + Math.cos(angle) * rS;
  const startY = s.y + Math.sin(angle) * rS;
  const endX = t.x - Math.cos(angle) * (rT + 4);
  const endY = t.y - Math.sin(angle) * (rT + 4);

  // Hover or selection glow
  if (isSelected || isHovered) {
    ctx.save();
    ctx.strokeStyle = isSelected ? "rgba(56, 189, 248, 0.4)" : "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = style.width + 5;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = isSelected ? "#38bdf8" : (isHovered ? "#f8fafc" : style.stroke);
  ctx.lineWidth = isSelected ? style.width + 1.2 : style.width;
  if (style.dash && style.dash.length > 0) {
    ctx.setLineDash(style.dash);
  }
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.restore();

  // Forward arrow
  if (style.arrow) {
    drawArrowHead(ctx, startX, startY, endX, endY, isSelected ? "#38bdf8" : style.stroke, 10);
  }

  // End-anchored portal badge at 20% distance from source (or 80% if locked on target)
  if (icon) {
    const badgeT = edge.props?.locked ? 0.22 : 0.25;
    const badgeX = startX + (endX - startX) * badgeT;
    const badgeY = startY + (endY - startY) * badgeT;

    drawPortalBadge(ctx, badgeX, badgeY, icon, isSelected);
  }
}

/**
 * Draws asymmetric opposing curved rails via quadratic Bezier curves.
 */
function drawAsymmetricCurvedPair(ctx, edgeA, edgeB, s, t, selectedEdge, hoveredEdge) {
  const angle = Math.atan2(t.y - s.y, t.x - s.x);
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);
  const midX = (s.x + t.x) / 2;
  const midY = (s.y + t.y) / 2;
  const offset = 34;

  const ctrlA = { x: midX + perpX * offset, y: midY + perpY * offset };
  const ctrlB = { x: midX - perpX * offset, y: midY - perpY * offset };

  drawSingleCurvedRail(ctx, edgeA, s, ctrlA, t, selectedEdge, hoveredEdge);
  drawSingleCurvedRail(ctx, edgeB, t, ctrlB, s, selectedEdge, hoveredEdge);
}

/**
 * Helper to draw a single directed curved rail between p0 and p2 with control point p1.
 */
function drawSingleCurvedRail(ctx, edge, p0, p1, p2, selectedEdge, hoveredEdge) {
  const isSelected = selectedEdge && selectedEdge.id === edge.id;
  const isHovered = hoveredEdge && hoveredEdge.id === edge.id;

  let style = EDGE_STYLES[edge.type] || EDGE_STYLES.CONNECTS_TO;
  let icon = "";
  if (edge.type === "CONNECTS_TO") {
    const connStyle = getConnectsToStyle(edge);
    style = { ...style, stroke: connStyle.stroke, width: connStyle.width, dash: connStyle.dash };
    icon = connStyle.icon;
  }

  const rS = p0.radius || 24;
  const rT = p2.radius || 24;

  const angleStart = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const angleEnd = Math.atan2(p2.y - p1.y, p2.x - p1.x);

  const startPt = {
    x: p0.x + Math.cos(angleStart) * rS,
    y: p0.y + Math.sin(angleStart) * rS
  };
  const endPt = {
    x: p2.x - Math.cos(angleEnd) * (rT + 4),
    y: p2.y - Math.sin(angleEnd) * (rT + 4)
  };

  // Glow if selected or hovered
  if (isSelected || isHovered) {
    ctx.save();
    ctx.strokeStyle = isSelected ? "rgba(56, 189, 248, 0.4)" : "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = style.width + 5;
    ctx.beginPath();
    ctx.moveTo(startPt.x, startPt.y);
    ctx.quadraticCurveTo(p1.x, p1.y, endPt.x, endPt.y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = isSelected ? "#38bdf8" : (isHovered ? "#f8fafc" : style.stroke);
  ctx.lineWidth = isSelected ? style.width + 1.2 : style.width;
  if (style.dash && style.dash.length > 0) {
    ctx.setLineDash(style.dash);
  }
  ctx.beginPath();
  ctx.moveTo(startPt.x, startPt.y);
  ctx.quadraticCurveTo(p1.x, p1.y, endPt.x, endPt.y);
  ctx.stroke();
  ctx.restore();

  // Draw arrow at end point
  drawArrowHead(ctx, p1.x, p1.y, endPt.x, endPt.y, isSelected ? "#38bdf8" : style.stroke, 10);

  // End-anchored portal badge along the curve at t = 0.25 (near entrance portal)
  if (icon) {
    const badgePt = getQuadBezierPoint(startPt, p1, endPt, 0.25);
    drawPortalBadge(ctx, badgePt.x, badgePt.y, icon, isSelected);
  }
}

/**
 * Draws discrete round portal badge with icon.
 */
function drawPortalBadge(ctx, x, y, icon, isSelected) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.fill();
  ctx.lineWidth = isSelected ? 2 : 1;
  ctx.strokeStyle = isSelected ? "#38bdf8" : "#475569";
  ctx.stroke();

  ctx.font = "12px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(icon, x, y + 0.5);
  ctx.restore();
}
