// src/rendering/three/diorama/barrier-builder.ts

import * as THREE from "three";
import type { ConduitSplineSpec } from "../../../spatial/domain/spatial-types.js";

/**
 * Builds a procedural 3D physical lock/barrier mesh located at the conduit barrier position.
 */
export function buildBarrierMesh(spec: ConduitSplineSpec): THREE.Group | null {
  if (!spec.barrierPosition || !spec.lockType) {
    return null;
  }

  const group = new THREE.Group();
  group.name = `barrier_${spec.edgeId}`;
  (group as any).userData = { edgeId: spec.edgeId, lockType: spec.lockType, isLocked: spec.isLocked };

  const { x, y, z } = spec.barrierPosition;
  group.position.set(x, y, z);

  const isLocked = spec.isLocked;
  const lockColor = isLocked ? 0xef4444 : 0x22c55e; // Red if locked, green if unlocked

  if (spec.lockType === "security_gate") {
    // Outer metal gate frame
    const frameGeom = new THREE.BoxGeometry(7, 8, 1);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.8,
      roughness: 0.2
    });
    const frame = new THREE.Mesh(frameGeom, frameMat);
    group.add(frame);

    // Vertical bars
    const barGeom = new THREE.CylinderGeometry(0.2, 0.2, isLocked ? 7 : 2, 8);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.1
    });

    const barOffsets = [-2.2, -1.1, 0, 1.1, 2.2];
    for (const ox of barOffsets) {
      const bar = new THREE.Mesh(barGeom, barMat);
      bar.position.set(ox, isLocked ? 0 : -2.5, 0);
      group.add(bar);
    }

    // Emissive Lock Core indicator
    const lockCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.8, 16, 16),
      new THREE.MeshStandardMaterial({
        color: lockColor,
        emissive: lockColor,
        emissiveIntensity: 0.8,
        roughness: 0.3
      })
    );
    lockCore.position.set(0, 0, 0.6);
    group.add(lockCore);
  } else if (spec.lockType === "pipe_valve") {
    // Heavy industrial valve wheel
    const torusGeom = new THREE.TorusGeometry(2.5, 0.4, 8, 24);
    const valveMat = new THREE.MeshStandardMaterial({
      color: isLocked ? 0xb91c1c : 0x15803d,
      metalness: 0.7,
      roughness: 0.3
    });
    const wheel = new THREE.Mesh(torusGeom, valveMat);
    wheel.rotation.x = Math.PI / 2;
    group.add(wheel);

    // Cross spoke bars
    const spokeGeom = new THREE.CylinderGeometry(0.25, 0.25, 5, 8);
    const spoke1 = new THREE.Mesh(spokeGeom, valveMat);
    spoke1.rotation.z = Math.PI / 2;
    const spoke2 = new THREE.Mesh(spokeGeom, valveMat);
    group.add(spoke1);
    group.add(spoke2);
  } else {
    // Default: Glowing laser barrier lattice
    const laserGeom = new THREE.CylinderGeometry(0.15, 0.15, 6, 8);
    laserGeom.rotateZ(Math.PI / 2);
    const laserMat = new THREE.MeshStandardMaterial({
      color: lockColor,
      emissive: lockColor,
      emissiveIntensity: isLocked ? 1.0 : 0.2,
      transparent: true,
      opacity: isLocked ? 0.9 : 0.3
    });

    for (let i = -2; i <= 2; i += 1.2) {
      const laserBeam = new THREE.Mesh(laserGeom, laserMat);
      laserBeam.position.set(0, i, 0);
      group.add(laserBeam);
    }
  }

  return group;
}
