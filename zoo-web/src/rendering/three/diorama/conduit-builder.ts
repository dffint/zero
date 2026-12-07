// src/rendering/three/diorama/conduit-builder.ts

import * as THREE from "three";
import type { ConduitSplineSpec } from "../../../spatial/domain/spatial-types.js";

export const CONDUIT_COLORS: Record<string, number> = {
  aquatic_subterranean: 0x0284c7, // Deep marine blue
  climber_catwalk: 0xf59e0b,      // Amber catwalk
  ground_walkway: 0x0ea5e9        // Sky blue corridor
};

/**
 * Builds an extruded 3D acrylic conduit tube along spline control points.
 */
export function buildConduitMesh(spec: ConduitSplineSpec): THREE.Group {
  const group = new THREE.Group();
  group.name = `conduit_${spec.edgeId}`;
  (group as any).userData = { edgeId: spec.edgeId, spec };

  if (spec.controlPoints.length < 2) {
    return group;
  }

  const vectors = spec.controlPoints.map(p => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(vectors, false, "catmullrom", 0.2);

  const tubeRadius = spec.elevationProfile === "aquatic_subterranean" ? 2.6 : 2.2;
  const segments = Math.max(20, spec.controlPoints.length * 6);
  const geometry = new THREE.TubeGeometry(curve, segments, tubeRadius, 10, false);

  const tubeColor = CONDUIT_COLORS[spec.elevationProfile] || CONDUIT_COLORS.ground_walkway;
  const material = new THREE.MeshStandardMaterial({
    color: tubeColor,
    transparent: true,
    opacity: 0.65,
    roughness: 0.15,
    metalness: 0.2,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { edgeId: spec.edgeId, isConduit: true };
  group.add(mesh);

  // Terminal rings at ends
  const ringGeom = new THREE.TorusGeometry(tubeRadius + 0.4, 0.35, 8, 16);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.8,
    roughness: 0.2
  });

  const startPt = vectors[0];
  const endPt = vectors[vectors.length - 1];

  const startRing = new THREE.Mesh(ringGeom, ringMat);
  startRing.position.copy(startPt);
  group.add(startRing);

  const endRing = new THREE.Mesh(ringGeom, ringMat);
  endRing.position.copy(endPt);
  group.add(endRing);

  return group;
}
