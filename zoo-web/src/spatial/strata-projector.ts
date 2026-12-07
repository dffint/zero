// src/spatial/strata-projector.ts

import type {
  GraphSnapshot,
  GraphNode,
  GraphEdge,
  NodeLabel
} from "../core/domain/graph-types.js";
import type {
  StrataLayerId,
  StrataNodePosition,
  StrataEdgeSpec,
  WorldCoord3D
} from "./domain/spatial-types.js";

export const STRATA_Z_OFFSETS: Record<StrataLayerId, number> = {
  0: 0,     // Strata 0: Topology (Zones, Exits)
  1: 80,    // Strata 1: Dynamic Actors (Animals, Guards)
  2: 160,   // Strata 2: Items & Containers
  3: 240    // Strata 3: Constraints & Rules
};

export const STRATA_LABEL_COLORS: Record<string, string> = {
  Zone: "#10b981",
  Animal: "#f59e0b",
  Item: "#3b82f6",
  Container: "#64748b",
  Guard: "#ef4444",
  Exit: "#ef4444",
  Default: "#8b5cf6"
};

export const STRATA_EDGE_COLORS: Record<string, string> = {
  CONNECTS_TO: "#38bdf8",
  IN_ZONE: "#f59e0b",
  CARRIES: "#a855f7",
  WANTS: "#ec4899",
  UNLOCKS: "#22c55e",
  REQUIRES_TRAIT: "#eab308",
  DEFAULT: "#94a3b8"
};

/**
 * Determines the semantic strata layer for a node based on its labels and properties.
 */
export function getStrataLayer(node: GraphNode): StrataLayerId {
  const lbl = Array.isArray(node.labels)
    ? node.labels[0]
    : ((node.label || node.labels) as NodeLabel);

  if (lbl === "Zone" || node.props?.isExit !== undefined) return 0;
  if (lbl === "Animal" || lbl === "Guard") return 1;
  if (lbl === "Item" || lbl === "Container") return 2;
  return 3;
}

/**
 * Determines primary display label.
 */
export function getNodePrimaryLabel(node: GraphNode): string {
  if (Array.isArray(node.labels) && node.labels.length > 0) {
    return node.labels[0];
  }
  return (node.label as string) || "Default";
}

/**
 * Computes 3D coordinates for all nodes in a stratified graph layout.
 */
export function computeStrataLayout(snapshot: GraphSnapshot): {
  nodes: StrataNodePosition[];
  edges: StrataEdgeSpec[];
  nodePosMap: Map<string | number, StrataNodePosition>;
} {
  const nodes = snapshot.nodes || [];
  const edges = snapshot.edges || [];
  const nodePosMap = new Map<string | number, StrataNodePosition>();

  // 1. Partition nodes by Strata layer
  const zones: GraphNode[] = [];
  const actors: GraphNode[] = [];
  const items: GraphNode[] = [];
  const constraints: GraphNode[] = [];

  for (const n of nodes) {
    const layer = getStrataLayer(n);
    if (layer === 0) zones.push(n);
    else if (layer === 1) actors.push(n);
    else if (layer === 2) items.push(n);
    else constraints.push(n);
  }

  // 2. Position Layer 0 (Zones) on an orbital / grid plane at Z = 0
  const zoneRadius = Math.max(140, zones.length * 28);
  zones.forEach((z, idx) => {
    let x: number;
    let y: number;

    // Use gx/gy if present in props (procedural layout hint), scaled to world units
    if (typeof z.props.gx === "number" && typeof z.props.gy === "number") {
      x = (z.props.gx - 11) * 22;
      y = (z.props.gy - 8) * 22;
    } else {
      const angle = (idx / Math.max(1, zones.length)) * Math.PI * 2;
      x = Math.cos(angle) * zoneRadius;
      y = Math.sin(angle) * zoneRadius;
    }

    const primaryLabel = getNodePrimaryLabel(z);
    const pos: StrataNodePosition = {
      nodeId: z.id,
      label: primaryLabel,
      name: (z.props.name as string) || `Zone ${z.id}`,
      emoji: (z.props.emoji as string) || (z.props.isExit ? "🚨" : "🗺️"),
      strataLayer: 0,
      coord: { x, y, z: STRATA_Z_OFFSETS[0] },
      colorHex: z.props.isExit ? STRATA_LABEL_COLORS.Exit : STRATA_LABEL_COLORS.Zone,
      radius: z.props.isExit ? 12 : 10
    };
    nodePosMap.set(z.id, pos);
  });

  // 3. Position Layer 1 (Actors) - Hovering near their host zone at Z = 80
  const actorZoneCount = new Map<string | number, number>();
  actors.forEach((a) => {
    // Find IN_ZONE edge if it exists
    const inZoneEdge = edges.find(
      (e) => String(e.source) === String(a.id) && e.type === "IN_ZONE"
    );
    const hostZone = inZoneEdge ? nodePosMap.get(inZoneEdge.target) : null;

    let x = 0;
    let y = 0;
    if (hostZone) {
      const count = actorZoneCount.get(hostZone.nodeId) || 0;
      actorZoneCount.set(hostZone.nodeId, count + 1);
      const angle = count * 1.5;
      x = hostZone.coord.x + Math.cos(angle) * 24;
      y = hostZone.coord.y + Math.sin(angle) * 24;
    } else {
      const angle = (actors.indexOf(a) / Math.max(1, actors.length)) * Math.PI * 2;
      x = Math.cos(angle) * (zoneRadius * 0.6);
      y = Math.sin(angle) * (zoneRadius * 0.6);
    }

    const primaryLabel = getNodePrimaryLabel(a);
    const pos: StrataNodePosition = {
      nodeId: a.id,
      label: primaryLabel,
      name: (a.props.name as string) || `Animal ${a.id}`,
      emoji: (a.props.emoji as string) || "🐾",
      strataLayer: 1,
      coord: { x, y, z: STRATA_Z_OFFSETS[1] },
      colorHex: STRATA_LABEL_COLORS[primaryLabel] || STRATA_LABEL_COLORS.Animal,
      radius: 8.5
    };
    nodePosMap.set(a.id, pos);
  });

  // 4. Position Layer 2 (Items/Containers) - Hovering above carrier or zone at Z = 160
  items.forEach((item, idx) => {
    // Find carrier (CARRIES) or zone (IN_ZONE)
    const carriedEdge = edges.find(
      (e) => String(e.target) === String(item.id) && e.type === "CARRIES"
    );
    const carrier = carriedEdge ? nodePosMap.get(carriedEdge.source) : null;

    const inZoneEdge = edges.find(
      (e) => String(e.source) === String(item.id) && e.type === "IN_ZONE"
    );
    const hostZone = inZoneEdge ? nodePosMap.get(inZoneEdge.target) : null;

    let x = 0;
    let y = 0;
    if (carrier) {
      x = carrier.coord.x + 12;
      y = carrier.coord.y + 12;
    } else if (hostZone) {
      x = hostZone.coord.x - 16;
      y = hostZone.coord.y + 16;
    } else {
      const angle = (idx / Math.max(1, items.length)) * Math.PI * 2;
      x = Math.cos(angle) * (zoneRadius * 0.8);
      y = Math.sin(angle) * (zoneRadius * 0.8);
    }

    const primaryLabel = getNodePrimaryLabel(item);
    const pos: StrataNodePosition = {
      nodeId: item.id,
      label: primaryLabel,
      name: (item.props.name as string) || `Item ${item.id}`,
      emoji: (item.props.emoji as string) || (primaryLabel === "Container" ? "🗄️" : "🔑"),
      strataLayer: 2,
      coord: { x, y, z: STRATA_Z_OFFSETS[2] },
      colorHex: STRATA_LABEL_COLORS[primaryLabel] || STRATA_LABEL_COLORS.Item,
      radius: 6.5
    };
    nodePosMap.set(item.id, pos);
  });

  // 5. Position Layer 3 (Constraints / Rules) at Z = 240
  constraints.forEach((c, idx) => {
    const angle = (idx / Math.max(1, constraints.length)) * Math.PI * 2;
    const x = Math.cos(angle) * (zoneRadius * 0.9);
    const y = Math.sin(angle) * (zoneRadius * 0.9);

    const primaryLabel = getNodePrimaryLabel(c);
    const pos: StrataNodePosition = {
      nodeId: c.id,
      label: primaryLabel,
      name: (c.props.name as string) || `Constraint ${c.id}`,
      emoji: (c.props.emoji as string) || "⚙️",
      strataLayer: 3,
      coord: { x, y, z: STRATA_Z_OFFSETS[3] },
      colorHex: STRATA_LABEL_COLORS.Default,
      radius: 6.0
    };
    nodePosMap.set(c.id, pos);
  });

  // 6. Build 3D Strata Edge Specs with Bezier 3D Control Points
  const strataEdges: StrataEdgeSpec[] = [];
  for (const edge of edges) {
    const src = nodePosMap.get(edge.source);
    const tgt = nodePosMap.get(edge.target);
    if (!src || !tgt) continue;

    const isCrossLayer = src.strataLayer !== tgt.strataLayer;

    // Calculate 3D mid-point with curvature arch
    const midX = (src.coord.x + tgt.coord.x) / 2;
    const midY = (src.coord.y + tgt.coord.y) / 2;
    const midZ = (src.coord.z + tgt.coord.z) / 2;

    // Arch outward in 3D to prevent edge overlap
    const archHeight = isCrossLayer ? 18 : 12;
    const controlPoint: WorldCoord3D = {
      x: midX,
      y: midY + (isCrossLayer ? 0 : archHeight),
      z: midZ + (isCrossLayer ? archHeight : 0)
    };

    const colorHex = STRATA_EDGE_COLORS[edge.type] || STRATA_EDGE_COLORS.DEFAULT;
    const dashed = edge.type === "WANTS" || edge.type === "REQUIRES_TRAIT";

    strataEdges.push({
      edgeId: edge.id,
      sourceId: src.nodeId,
      targetId: tgt.nodeId,
      edgeType: edge.type,
      sourceCoord: src.coord,
      targetCoord: tgt.coord,
      controlPoint,
      colorHex,
      dashed,
      isCrossLayer
    });
  }

  const resultNodes = Array.from(nodePosMap.values());
  return {
    nodes: resultNodes,
    edges: strataEdges,
    nodePosMap
  };
}
