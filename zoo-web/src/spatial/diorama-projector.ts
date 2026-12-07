// src/spatial/diorama-projector.ts

import type {
  NodeId,
  GraphNode,
  GraphEdge,
  BiomeType
} from "../core/domain/graph-types.js";
import type {
  WorldCoord3D,
  DioramaPedestalSpec,
  PedestalPorts
} from "./domain/spatial-types.js";
import {
  SECTOR_SLOTS,
  inferBiome,
  buildProceduralMap,
  computePositions
} from "../components/viewport/zoo-map-grid.js";
import { buildOrthogonalTilePath } from "../components/viewport/zoo-map-pathfinder.js";

export const METRIC_TILE_SIZE = 12;
export const GRID_COLS = 22;
export const GRID_ROWS = 16;

export const BIOME_ELEVATIONS: Record<string, number> = {
  water: -2.0,
  aquatic: -2.0,
  grass: 0.0,
  sand: 0.0,
  ice: 0.5,
  plaza: 1.5,
  metal: 1.0,
  exit: 4.0,
  ground: -1.0
};

export interface DioramaEntityPosition {
  readonly entityId: NodeId;
  readonly label: string;
  readonly name: string;
  readonly emoji: string;
  readonly zoneId: NodeId | null;
  readonly coord: WorldCoord3D;
  readonly baseElevation: number;
  readonly carriedItems: readonly GraphNode[];
  readonly wantedItems: readonly GraphNode[];
}

export interface DioramaLayout {
  readonly pedestals: readonly DioramaPedestalSpec[];
  readonly pedestalMap: ReadonlyMap<NodeId, DioramaPedestalSpec>;
  readonly entities: readonly DioramaEntityPosition[];
  readonly entityMap: ReadonlyMap<NodeId, DioramaEntityPosition>;
  readonly mapBounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
    readonly width: number;
    readonly depth: number;
  };
}

/**
 * Converts 2D grid column and row into 3D metric world coordinates.
 */
export function gridTileToWorld(col: number, row: number, elevation: number = 0): WorldCoord3D {
  return {
    x: (col - GRID_COLS / 2 + 0.5) * METRIC_TILE_SIZE,
    y: elevation,
    z: (row - GRID_ROWS / 2 + 0.5) * METRIC_TILE_SIZE
  };
}

/**
 * Converts 3D world coordinate back to closest 2D grid tile.
 */
export function worldToGridTile(coord: WorldCoord3D): { col: number; row: number } {
  const col = Math.round(coord.x / METRIC_TILE_SIZE + GRID_COLS / 2 - 0.5);
  const row = Math.round(coord.z / METRIC_TILE_SIZE + GRID_ROWS / 2 - 0.5);
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, col)),
    row: Math.max(0, Math.min(GRID_ROWS - 1, row))
  };
}

/**
 * Resolves vertical elevation offset for a given biome.
 */
export function getBiomeElevation(biome: string): number {
  return BIOME_ELEVATIONS[biome] ?? 0.0;
}

/**
 * Projects a 2D zone slot and biome into a full 3D DioramaPedestalSpec.
 */
export function projectZonePedestal(
  zone: GraphNode,
  slot: { c0: number; r0: number; w: number; h: number }
): DioramaPedestalSpec {
  const biome = (inferBiome(zone.props) || "grass") as BiomeType;
  const isExit = Boolean(zone.props?.isExit);
  const elevation = isExit ? BIOME_ELEVATIONS.exit : getBiomeElevation(biome);

  const width = slot.w * METRIC_TILE_SIZE;
  const depth = slot.h * METRIC_TILE_SIZE;
  const height = 4.0; // standard pedestal platform depth

  const centerCol = slot.c0 + slot.w / 2 - 0.5;
  const centerRow = slot.r0 + slot.h / 2 - 0.5;
  const center = gridTileToWorld(centerCol, centerRow, elevation);

  const halfW = width / 2;
  const halfD = depth / 2;

  const ports: PedestalPorts = {
    north: { x: center.x, y: center.y, z: center.z - halfD },
    south: { x: center.x, y: center.y, z: center.z + halfD },
    east:  { x: center.x + halfW, y: center.y, z: center.z },
    west:  { x: center.x - halfW, y: center.y, z: center.z }
  };

  return {
    zoneId: zone.id,
    name: String(zone.props?.name ?? zone.id),
    biome,
    isExit,
    center,
    dimensions: {
      width,
      depth,
      height
    },
    elevation,
    bevelSize: 0.4,
    ports
  };
}

/**
 * Main Projection Pipeline: Transforms nodes and edges into 3D Diorama layout.
 */
export function projectDiorama(nodes: GraphNode[] = [], edges: GraphEdge[] = []): DioramaLayout {
  const { terrainGrid, zoneRects } = buildProceduralMap(nodes);
  const posMap = computePositions(nodes, edges, zoneRects, terrainGrid, buildOrthogonalTilePath);

  const pedestals: DioramaPedestalSpec[] = [];
  const pedestalMap = new Map<NodeId, DioramaPedestalSpec>();

  for (const [zoneId, rect] of zoneRects.entries()) {
    const spec = projectZonePedestal(rect.node, rect);
    pedestals.push(spec);
    pedestalMap.set(zoneId, spec);
  }

  const entities: DioramaEntityPosition[] = [];
  const entityMap = new Map<NodeId, DioramaEntityPosition>();

  for (const [entityId, pos] of posMap.entries()) {
    const node = pos.node;
    const label = Array.isArray(node.labels) ? node.labels[0] : (node.labels || "Entity");
    if (label === "Zone" || label === "Level") continue;

    // Determine zone & elevation
    let zoneId: NodeId | null = null;
    const inZone = edges.find(e => e.source === entityId && e.type === "IN_ZONE");
    if (inZone) {
      zoneId = inZone.target;
    }

    const pedestal = zoneId ? pedestalMap.get(zoneId) : null;
    const baseElevation = pedestal ? pedestal.elevation : 0.0;
    const coord = gridTileToWorld(pos.gx, pos.gy, baseElevation + 0.8); // 0.8 units above floor

    const entityPos: DioramaEntityPosition = {
      entityId,
      label,
      name: String(node.props?.name ?? entityId),
      emoji: String(node.props?.emoji ?? "📍"),
      zoneId,
      coord,
      baseElevation,
      carriedItems: pos.carriedItems || [],
      wantedItems: pos.wantedItems || []
    };

    entities.push(entityPos);
    entityMap.set(entityId, entityPos);
  }

  const halfWidth = (GRID_COLS * METRIC_TILE_SIZE) / 2;
  const halfDepth = (GRID_ROWS * METRIC_TILE_SIZE) / 2;

  return {
    pedestals,
    pedestalMap,
    entities,
    entityMap,
    mapBounds: {
      minX: -halfWidth,
      maxX: halfWidth,
      minZ: -halfDepth,
      maxZ: halfDepth,
      width: GRID_COLS * METRIC_TILE_SIZE,
      depth: GRID_ROWS * METRIC_TILE_SIZE
    }
  };
}
