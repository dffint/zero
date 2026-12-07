// src/rendering/three/diorama/pedestal-builder.ts

import * as THREE from "three";
import type { DioramaPedestalSpec } from "../../../spatial/domain/spatial-types.js";

export const BIOME_MATERIALS: Record<string, { color: number; roughness: number; metalness: number; opacity?: number; emissive?: number }> = {
  water: { color: 0x0284c7, roughness: 0.1, metalness: 0.2, opacity: 0.85 },
  aquatic: { color: 0x0284c7, roughness: 0.1, metalness: 0.2, opacity: 0.85 },
  grass: { color: 0x15803d, roughness: 0.8, metalness: 0.05 },
  sand: { color: 0xb45309, roughness: 0.9, metalness: 0.05 },
  ice: { color: 0x38bdf8, roughness: 0.15, metalness: 0.2, opacity: 0.9 },
  plaza: { color: 0x475569, roughness: 0.7, metalness: 0.1 },
  metal: { color: 0x374151, roughness: 0.4, metalness: 0.7 },
  exit: { color: 0x9a3412, roughness: 0.5, metalness: 0.3, emissive: 0x431407 }
};

/**
 * Creates a beveled extruded geometry for a zone pedestal.
 */
export function createPedestalGeometry(width: number, depth: number, height: number, bevelSize: number = 0.4): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfW = width / 2;
  const halfD = depth / 2;

  shape.moveTo(-halfW, -halfD);
  shape.lineTo(halfW, -halfD);
  shape.lineTo(halfW, halfD);
  shape.lineTo(-halfW, halfD);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize
  });

  // Rotate geometry so depth extrusion faces downwards along -Y
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, -height / 2, 0);
  return geometry;
}

/**
 * Creates a canvas-based text sprite for the zone title badge.
 */
export function createZoneTitleSprite(name: string, isExit: boolean): THREE.Sprite {
  if (typeof document === "undefined") {
    return new THREE.Sprite();
  }

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = isExit ? "rgba(185, 28, 28, 0.85)" : "rgba(15, 23, 42, 0.85)";
    ctx.roundRect(16, 20, 480, 88, 16);
    ctx.fill();

    ctx.strokeStyle = isExit ? "#f87171" : "#38bdf8";
    ctx.lineWidth = 4;
    ctx.roundRect(16, 20, 480, 88, 16);
    ctx.stroke();

    ctx.font = "bold 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(name, 256, 64);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const spriteMaterial = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false
  });

  const sprite = new THREE.Sprite(spriteMaterial);
  sprite.scale.set(30, 7.5, 1);
  return sprite;
}

/**
 * Builds a complete 3D Zone Pedestal Mesh Group.
 */
export function buildPedestalMesh(spec: DioramaPedestalSpec): THREE.Group {
  const group = new THREE.Group();
  group.name = `pedestal_${spec.zoneId}`;
  (group as any).userData = { zoneId: spec.zoneId, spec };

  const { width, depth, height } = spec.dimensions;
  const geometry = createPedestalGeometry(width, depth, height, spec.bevelSize);

  const matConfig = BIOME_MATERIALS[spec.biome] || BIOME_MATERIALS.grass;
  const material = new THREE.MeshStandardMaterial({
    color: matConfig.color,
    roughness: matConfig.roughness,
    metalness: matConfig.metalness,
    transparent: Boolean(matConfig.opacity),
    opacity: matConfig.opacity ?? 1.0,
    emissive: matConfig.emissive ?? 0x000000
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { zoneId: spec.zoneId, isPedestalFloor: true };
  group.add(mesh);

  // Position group at center
  group.position.set(spec.center.x, spec.center.y, spec.center.z);

  // Add Zone Title billboard floating slightly above pedestal
  const titleSprite = createZoneTitleSprite(spec.name, spec.isExit);
  titleSprite.position.set(0, 10, -depth / 2 + 6);
  group.add(titleSprite);

  return group;
}
