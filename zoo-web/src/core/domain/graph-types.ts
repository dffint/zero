// src/core/domain/graph-types.ts

/**
 * Universal identifiers for RelateDb graph nodes and edges.
 */
export type NodeId = number | string;
export type EdgeId = number | string;

/**
 * Recognized node labels in the Zoo Escape Cypher schema.
 */
export type NodeLabel =
  | "Zone"
  | "Animal"
  | "Item"
  | "Container"
  | "Guard"
  | "Level";

/**
 * Recognized relationship types in the Zoo Escape Cypher schema.
 */
export type EdgeType =
  | "CONNECTS_TO"
  | "IN_ZONE"
  | "CARRIES"
  | "WANTS"
  | "UNLOCKS"
  | "REQUIRES_TRAIT";

/**
 * Physical & psychological animal traits.
 */
export type AnimalTrait =
  | "aquatic"
  | "climber"
  | "heavy"
  | "lockpick"
  | "stealth"
  | "speedy"
  | "pack_leader";

/**
 * Procedural biomes determining visual styling and spatial elevation.
 */
export type BiomeType =
  | "grass"
  | "water"
  | "sand"
  | "ice"
  | "plaza"
  | "metal"
  | "exit"
  | "ground"
  | "title";

/**
 * Types of physical barriers obstructing conduits and containers.
 */
export type LockType =
  | "security_gate"
  | "pipe_valve"
  | "cage_lock"
  | "heavy_grate"
  | "safe_dial"
  | "vending_slot";

/**
 * Node properties for Animal entities.
 */
export interface AnimalNodeProps {
  name: string;
  species?: string;
  emoji?: string;
  trait?: AnimalTrait;
  escaped?: boolean;
  [key: string]: unknown;
}

/**
 * Node properties for Zone entities.
 */
export interface ZoneNodeProps {
  name: string;
  emoji?: string;
  biome?: BiomeType;
  isExit?: boolean;
  gx?: number;
  gy?: number;
  [key: string]: unknown;
}

/**
 * Node properties for Item entities.
 */
export interface ItemNodeProps {
  name: string;
  emoji?: string;
  unlocks?: LockType | string;
  value?: number;
  isFood?: boolean;
  [key: string]: unknown;
}

/**
 * Node properties for Container entities (safes, crates, vending machines).
 */
export interface ContainerNodeProps {
  name: string;
  emoji?: string;
  locked: boolean;
  lockType?: LockType | string;
  unlocks?: string;
  [key: string]: unknown;
}

/**
 * Relationship properties for CONNECTS_TO edges.
 */
export interface ConnectsToEdgeProps {
  icon?: string;
  locked?: boolean;
  lockType?: LockType | string;
  trait?: AnimalTrait | string;
  bidirectional?: boolean;
  [key: string]: unknown;
}

/**
 * Generic graph node representation as fetched from RelateDb WASM.
 */
export interface GraphNode<TProps = Record<string, unknown>> {
  id: NodeId;
  label?: NodeLabel | string;
  labels: string[];
  props: TProps;
}

/**
 * Generic graph relationship representation as fetched from RelateDb WASM.
 */
export interface GraphEdge<TProps = Record<string, unknown>> {
  id: EdgeId;
  source: NodeId;
  target: NodeId;
  type: EdgeType | string;
  props: TProps;
}

/**
 * Complete immutable snapshot of the RelateDb graph.
 */
export interface GraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
  durationMs?: number;
}

/**
 * Telemetry emitted on every Cypher query execution.
 */
export interface CypherTelemetryEvent {
  cypher: string;
  durationMs: number;
  verb?: string;
  timestamp: number;
  affectedNodeIds?: NodeId[];
  affectedEdgeIds?: EdgeId[];
}

/**
 * Win condition result computed by the Heist Session.
 */
export interface WinStatus {
  hasWon: boolean;
  escapedCount: number;
  totalAnimals: number;
  stars: number;
  parMoves: number;
  movesUsed: number;
}
