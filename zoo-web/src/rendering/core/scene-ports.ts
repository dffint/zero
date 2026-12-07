// src/rendering/core/scene-ports.ts

import type { NodeId, EdgeId, GraphSnapshot } from "../../core/domain/graph-types.js";
import type { WorldCoord3D } from "../../spatial/domain/spatial-types.js";

/**
 * Camera operational modes.
 */
export type CameraMode =
  | "tactical_isometric"
  | "free_orbit"
  | "action_dolly"
  | "dual_lens";

/**
 * Raycast hit result from picking in the 3D scene.
 */
export interface RaycastHit {
  readonly kind: "zone_pedestal" | "entity_avatar" | "conduit" | "barrier";
  readonly targetId: NodeId | EdgeId;
  readonly worldPoint: WorldCoord3D;
  readonly normal?: WorldCoord3D;
  readonly rawElement?: unknown;
}

/**
 * Port: Abstract contract for 3D Viewport Engines (Three.js, Babylon.js, WebGPU).
 */
export interface SceneRendererPort {
  /**
   * Mounts the WebGL canvas into the provided DOM container element.
   */
  mount(container: HTMLElement): Promise<void>;

  /**
   * Detaches and unmounts the renderer from the DOM.
   */
  unmount(): void;

  /**
   * Updates the 3D scene state from an immutable RelateDb graph snapshot.
   */
  setGraph(snapshot: GraphSnapshot): void;

  /**
   * Resizes the WebGL viewport and updates camera projection matrices.
   */
  resize(width: number, height: number): void;

  /**
   * Executes a render loop step with the given frame delta time.
   */
  render(deltaTimeMs: number): void;

  /**
   * Comprehensive cleanup: disposes all geometries, materials, textures, and WebGL contexts.
   */
  dispose(): void;
}

/**
 * Port: Abstract contract for camera manipulation and choreography.
 */
export interface CameraRigPort {
  /**
   * Switches the active camera mode.
   */
  setMode(mode: CameraMode): void;

  /**
   * Smoothly animates the camera to frame a specific world coordinate.
   */
  focusOn(target: WorldCoord3D, transitionDurationMs?: number): void;

  /**
   * Rotates the tactical camera by 90 degrees in the specified direction.
   */
  rotateQuadrant(direction: "clockwise" | "counter_clockwise"): void;

  /**
   * Updates camera position, inertia damping, and orbit transitions.
   */
  update(deltaTimeMs: number): void;
}

/**
 * Port: Visual feedback for live RelateDb queries, mutations, and pathfinding.
 */
export interface TelemetryFxPort {
  /**
   * Triggers an illuminated pulse wave traveling along a 3D conduit.
   */
  triggerConduitPulse(
    conduitId: EdgeId,
    options: {
      colorHex: string;
      durationMs: number;
      speed?: number;
    }
  ): void;

  /**
   * Renders a glowing golden laser highlighting the shortest path to freedom.
   */
  highlightShortestPath(
    pathNodeIds: readonly NodeId[],
    pathEdgeIds: readonly EdgeId[]
  ): void;

  /**
   * Clears all active pathfinding highlights and laser beams.
   */
  clearHighlights(): void;

  /**
   * Spawns localized visual feedback (e.g. safe cracked, gate unlocked, squad escape).
   */
  triggerMutationVfx(
    kind: "unlock" | "safe_crack" | "escape" | "alert",
    position: WorldCoord3D
  ): void;
}

/**
 * Port: Synchronization between Diorama (Map) and Strata (Graph) in Dual-Lens mode.
 */
export interface DualLensSyncPort {
  /**
   * Highlights corresponding element in both viewports on pointer hover.
   */
  syncHover(targetId: NodeId | EdgeId | null): void;

  /**
   * Synchronizes selection state between both viewports.
   */
  syncSelection(targetId: NodeId | EdgeId | null): void;
}
