// src/spatial/trajectory-interpolator.ts

import type { NodeId } from "../core/domain/graph-types.js";
import type { WorldCoord3D, TrajectoryCurveSpec } from "./domain/spatial-types.js";

export interface TrajectoryOptions {
  readonly entityId?: NodeId;
  readonly peakHeight?: number;
  readonly durationMs?: number;
  readonly steps?: number;
}

/**
 * Computes a parabolic 3D flight trajectory curve between two spatial coordinates.
 */
export function computeTrajectory(
  from: WorldCoord3D,
  to: WorldCoord3D,
  options: TrajectoryOptions = {}
): TrajectoryCurveSpec {
  const entityId = options.entityId ?? "entity";
  const peakHeight = options.peakHeight ?? 4.0;
  const durationMs = options.durationMs ?? 450;
  const steps = Math.max(2, options.steps ?? 16);

  const keyframes: WorldCoord3D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    keyframes.push(evaluateParabolicPoint(from, to, peakHeight, t));
  }

  return {
    entityId,
    fromCoord: from,
    toCoord: to,
    peakHeight,
    durationMs,
    keyframes
  };
}

/**
 * Evaluates the parabolic trajectory at normalized time t in [0, 1].
 */
export function evaluateParabolicPoint(
  from: WorldCoord3D,
  to: WorldCoord3D,
  peakHeight: number,
  t: number
): WorldCoord3D {
  const clampedT = Math.max(0, Math.min(1, t));
  const x = from.x + (to.x - from.x) * clampedT;
  const z = from.z + (to.z - from.z) * clampedT;
  const baseY = from.y + (to.y - from.y) * clampedT;
  const arcY = 4 * peakHeight * clampedT * (1 - clampedT);

  return {
    x,
    y: baseY + arcY,
    z
  };
}

/**
 * Evaluates a TrajectoryCurveSpec at normalized progress t in [0, 1].
 */
export function evaluateTrajectory(
  trajectory: TrajectoryCurveSpec,
  t: number
): WorldCoord3D {
  return evaluateParabolicPoint(
    trajectory.fromCoord,
    trajectory.toCoord,
    trajectory.peakHeight,
    t
  );
}
