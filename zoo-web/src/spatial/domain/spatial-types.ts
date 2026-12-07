// src/spatial/domain/spatial-types.ts

import type {
  NodeId,
  EdgeId,
  BiomeType,
  AnimalTrait,
  LockType,
  EdgeType,
  NodeLabel
} from "../../core/domain/graph-types.js";

/**
 * 2D Grid tile coordinate (e.g. 22x16 procedural zoo map).
 */
export interface GridCoord2D {
  readonly col: number;
  readonly row: number;
}

/**
 * Procedural sector boundary definition.
 */
export interface SectorSlot {
  readonly c0: number;
  readonly r0: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Immutable 3D metric coordinate in world space.
 */
export interface WorldCoord3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Coordinate tuple shorthand [x, y, z].
 */
export type Vector3Tuple = readonly [x: number, y: number, z: number];

/**
 * 3D bounding box for collision and raycasting.
 */
export interface BoundingBox3D {
  readonly min: WorldCoord3D;
  readonly max: WorldCoord3D;
}

/**
 * 3D directional ports on the perimeter of a zone pedestal for conduit connections.
 */
export interface PedestalPorts {
  readonly north: WorldCoord3D;
  readonly south: WorldCoord3D;
  readonly east: WorldCoord3D;
  readonly west: WorldCoord3D;
}

/**
 * Pure spatial specification of an extruded 3D Zone Pedestal.
 */
export interface DioramaPedestalSpec {
  readonly zoneId: NodeId;
  readonly name: string;
  readonly biome: BiomeType;
  readonly isExit: boolean;
  readonly center: WorldCoord3D;
  readonly dimensions: {
    readonly width: number;
    readonly depth: number;
    readonly height: number;
  };
  readonly elevation: number;
  readonly bevelSize: number;
  readonly ports: PedestalPorts;
}

/**
 * Elevation profile classification for conduit routing.
 */
export type ConduitElevationProfile =
  | "ground_walkway"
  | "aquatic_subterranean"
  | "climber_catwalk"
  | "overhead_vent";

/**
 * Pure spatial specification of an extruded 3D Conduit connecting two zones.
 */
export interface ConduitSplineSpec {
  readonly edgeId: EdgeId;
  readonly sourceZoneId: NodeId;
  readonly targetZoneId: NodeId;
  readonly edgeType: EdgeType;
  readonly traitRequired: AnimalTrait | null;
  readonly lockType: LockType | null;
  readonly isLocked: boolean;
  readonly elevationProfile: ConduitElevationProfile;
  readonly controlPoints: readonly WorldCoord3D[];
  readonly midPoint: WorldCoord3D;
  readonly barrierPosition: WorldCoord3D | null;
}

/**
 * Semantic Strata layers for 3D Graph X-Ray visualization.
 * - Layer 0 (Z = 0): Physical Spatial Topology (Zone, Exit)
 * - Layer 1 (Z = +80): Dynamic Actors (Animal, Guard)
 * - Layer 2 (Z = +160): Inventory & Possessions (Item, Container)
 * - Layer 3 (Z = +240): Logical Constraints & Rules (Traits, Locks)
 */
export type StrataLayerId = 0 | 1 | 2 | 3;

/**
 * 3D node position in the stratified force-directed layout.
 */
export interface StrataNodePosition {
  readonly nodeId: NodeId;
  readonly label: NodeLabel | string;
  readonly name: string;
  readonly emoji: string;
  readonly strataLayer: StrataLayerId;
  readonly coord: WorldCoord3D;
  readonly colorHex: string;
  readonly radius: number;
}

/**
 * 3D multi-layer curved edge in the stratified graph.
 */
export interface StrataEdgeSpec {
  readonly edgeId: EdgeId;
  readonly sourceId: NodeId;
  readonly targetId: NodeId;
  readonly edgeType: EdgeType | string;
  readonly sourceCoord: WorldCoord3D;
  readonly targetCoord: WorldCoord3D;
  readonly controlPoint: WorldCoord3D;
  readonly colorHex: string;
  readonly dashed: boolean;
  readonly isCrossLayer: boolean;
}

/**
 * Parabolic flight / traversal trajectory specification.
 */
export interface TrajectoryCurveSpec {
  readonly entityId: NodeId;
  readonly fromCoord: WorldCoord3D;
  readonly toCoord: WorldCoord3D;
  readonly peakHeight: number;
  readonly durationMs: number;
  readonly keyframes: readonly WorldCoord3D[];
}
