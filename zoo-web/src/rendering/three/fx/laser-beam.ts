// src/rendering/three/fx/laser-beam.ts

import * as THREE from "three";
import type { WorldCoord3D } from "../../../spatial/domain/spatial-types.js";

export function createLaserBeamMesh(waypoints: readonly WorldCoord3D[], colorHex: number = 0xfacc15): THREE.Group {
  const group = new THREE.Group();
  group.name = "laser_beam_fx";

  if (waypoints.length < 2) return group;

  const vectors = waypoints.map(p => new THREE.Vector3(p.x, p.y + 1.2, p.z));
  const curve = new THREE.CatmullRomCurve3(vectors, false, "catmullrom", 0.1);

  // Inner intense laser core
  const coreGeom = new THREE.TubeGeometry(curve, Math.max(20, waypoints.length * 5), 0.6, 8, false);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95
  });
  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  group.add(coreMesh);

  // Outer emissive glow shroud
  const glowGeom = new THREE.TubeGeometry(curve, Math.max(20, waypoints.length * 5), 1.8, 8, false);
  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const glowMesh = new THREE.Mesh(glowGeom, glowMat);
  group.add(glowMesh);

  return group;
}
