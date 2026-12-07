// src/spatial/conduit-pathfinder-3d.ts

import type {
  NodeId,
  EdgeId,
  GraphEdge,
  AnimalTrait,
  LockType,
  EdgeType
} from "../core/domain/graph-types.js";
import type {
  WorldCoord3D,
  ConduitSplineSpec,
  ConduitElevationProfile,
  DioramaPedestalSpec
} from "./domain/spatial-types.js";
import { gridTileToWorld } from "./diorama-projector.js";
import { buildOrthogonalTilePath } from "../components/viewport/zoo-map-pathfinder.js";

export const AQUATIC_CONDUIT_DEPTH = -6.0;
export const CLIMBER_CATWALK_HEIGHT = 12.0;
export const WALKWAY_ELEVATION_OFFSET = 0.5;

/**
 * Projects a 2D tile path into a 3D spline trajectory with profile-specific elevations.
 */
export function projectTilePathTo3D(
  tilePath: readonly [col: number, row: number][],
  sourcePedestal: DioramaPedestalSpec,
  targetPedestal: DioramaPedestalSpec,
  profile: ConduitElevationProfile
): WorldCoord3D[] {
  if (tilePath.length === 0) {
    return [sourcePedestal.center, targetPedestal.center];
  }

  const n = tilePath.length;
  const points: WorldCoord3D[] = [];

  for (let i = 0; i < n; i++) {
    const [col, row] = tilePath[i];
    const t = n > 1 ? i / (n - 1) : 0.5;

    // Base elevation interpolated between source and target pedestals
    const baseElev = sourcePedestal.elevation * (1 - t) + targetPedestal.elevation * t;

    let y: number;
    if (profile === "aquatic_subterranean") {
      // Submerge in the middle, slope up to pedestals at ends
      if (i === 0) {
        y = sourcePedestal.elevation;
      } else if (i === n - 1) {
        y = targetPedestal.elevation;
      } else {
        const dipFactor = Math.sin(t * Math.PI);
        y = baseElev + (AQUATIC_CONDUIT_DEPTH - baseElev) * dipFactor;
      }
    } else if (profile === "climber_catwalk") {
      // Arch up in the middle
      if (i === 0) {
        y = sourcePedestal.elevation;
      } else if (i === n - 1) {
        y = targetPedestal.elevation;
      } else {
        const archFactor = Math.sin(t * Math.PI);
        y = baseElev + (CLIMBER_CATWALK_HEIGHT - baseElev) * archFactor;
      }
    } else {
      // Ground walkway
      y = baseElev + WALKWAY_ELEVATION_OFFSET;
    }

    points.push(gridTileToWorld(col, row, y));
  }

  return points;
}

/**
 * Resolves the elevation profile based on trait required.
 */
export function resolveElevationProfile(trait: AnimalTrait | null): ConduitElevationProfile {
  if (trait === "aquatic") return "aquatic_subterranean";
  if (trait === "climber") return "climber_catwalk";
  return "ground_walkway";
}

/**
 * Constructs a 3D ConduitSplineSpec for a passage edge.
 */
export function buildConduitSplineSpec(
  edge: GraphEdge,
  sourcePedestal: DioramaPedestalSpec,
  targetPedestal: DioramaPedestalSpec,
  zoneRectsMap?: Map<NodeId, any>
): ConduitSplineSpec {
  const trait = (edge.props?.trait as AnimalTrait) || null;
  const lockType = (edge.props?.lockType as LockType) || null;
  const isLocked = Boolean(edge.props?.locked ?? (lockType !== null));
  const profile = resolveElevationProfile(trait);

  // Construct fake slot rects if not provided
  const zA = zoneRectsMap?.get(sourcePedestal.zoneId) || {
    c0: Math.round(sourcePedestal.center.x / 12 + 11 - 1.5),
    r0: Math.round(sourcePedestal.center.z / 12 + 8 - 2),
    w: 3,
    h: 4,
    cx: Math.round(sourcePedestal.center.x / 12 + 11),
    cy: Math.round(sourcePedestal.center.z / 12 + 8)
  };

  const zB = zoneRectsMap?.get(targetPedestal.zoneId) || {
    c0: Math.round(targetPedestal.center.x / 12 + 11 - 1.5),
    r0: Math.round(targetPedestal.center.z / 12 + 8 - 2),
    w: 3,
    h: 4,
    cx: Math.round(targetPedestal.center.x / 12 + 11),
    cy: Math.round(targetPedestal.center.z / 12 + 8)
  };

  const tilePath = buildOrthogonalTilePath(zA, zB, trait);
  const controlPoints = projectTilePathTo3D(tilePath, sourcePedestal, targetPedestal, profile);

  // Compute mid point
  const midIndex = Math.floor(controlPoints.length / 2);
  const midPoint = controlPoints[midIndex] || {
    x: (sourcePedestal.center.x + targetPedestal.center.x) / 2,
    y: (sourcePedestal.center.y + targetPedestal.center.y) / 2,
    z: (sourcePedestal.center.z + targetPedestal.center.z) / 2
  };

  const barrierPosition = lockType !== null ? midPoint : null;

  return {
    edgeId: edge.id,
    sourceZoneId: sourcePedestal.zoneId,
    targetZoneId: targetPedestal.zoneId,
    edgeType: (edge.type as EdgeType) || "CONNECTS_TO",
    traitRequired: trait,
    lockType,
    isLocked,
    elevationProfile: profile,
    controlPoints,
    midPoint,
    barrierPosition
  };
}

/**
 * Builds conduit spline specs for all passage edges in the graph.
 */
export function buildAllConduits(
  edges: readonly GraphEdge[],
  pedestalMap: ReadonlyMap<NodeId, DioramaPedestalSpec>,
  zoneRectsMap?: Map<NodeId, any>
): ConduitSplineSpec[] {
  const conduits: ConduitSplineSpec[] = [];

  for (const edge of edges) {
    if (edge.type !== "CONNECTS_TO") continue;
    const srcPedestal = pedestalMap.get(edge.source);
    const tgtPedestal = pedestalMap.get(edge.target);

    if (srcPedestal && tgtPedestal) {
      conduits.push(buildConduitSplineSpec(edge, srcPedestal, tgtPedestal, zoneRectsMap));
    }
  }

  return conduits;
}
