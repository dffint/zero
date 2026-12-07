// src/rendering/three/strata/strata-graph-mesh.ts

import * as THREE from "three";
import type {
  StrataNodePosition,
  StrataEdgeSpec
} from "../../../spatial/domain/spatial-types.js";
import { STRATA_Z_OFFSETS } from "../../../spatial/strata-projector.js";

/**
 * Creates a high-DPI canvas sprite texture for node labels and emojis.
 */
export function createNodeSprite(
  emoji: string,
  name: string,
  colorHex: string
): THREE.Sprite {
  if (typeof document === "undefined") {
    return new THREE.Sprite();
  }

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, 256, 84);

    // Pill background
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 68, 16);
    ctx.fill();

    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Emoji
    ctx.font = "28px -apple-system, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(emoji || "⚪", 22, 42);

    // Label text
    ctx.font = "bold 20px -apple-system, system-ui, sans-serif";
    ctx.fillStyle = "#f8fafc";
    const truncated = name.length > 14 ? name.slice(0, 13) + "…" : name;
    ctx.fillText(truncated, 64, 42);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const spriteMaterial = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });

  const sprite = new THREE.Sprite(spriteMaterial);
  sprite.scale.set(36, 12, 1);
  return sprite;
}

/**
 * Creates semi-transparent reference grids representing each semantic strata layer.
 */
export function createStrataGridPlanes(): THREE.Group {
  const group = new THREE.Group();

  const layers = [
    { z: STRATA_Z_OFFSETS[0], label: "STRATA 0: TOPOLOGY (ZONES & EXITS)", color: "#10b981" },
    { z: STRATA_Z_OFFSETS[1], label: "STRATA 1: ACTORS (ANIMALS & SQUAD)", color: "#f59e0b" },
    { z: STRATA_Z_OFFSETS[2], label: "STRATA 2: ASSETS (ITEMS & SAFES)", color: "#3b82f6" }
  ];

  for (const layer of layers) {
    const grid = new THREE.GridHelper(520, 26, new THREE.Color(layer.color), new THREE.Color("#1e293b"));
    // Orient grid helper (which defaults to XZ) to XY plane at Z
    grid.rotation.x = Math.PI / 2;
    grid.position.z = layer.z;
    // Lower opacity
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.22;
        m.depthWrite = false;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.22;
      grid.material.depthWrite = false;
    }
    group.add(grid);
  }

  return group;
}

/**
 * Builds 3D curved tube geometry for a strata edge.
 */
export function createEdgeMesh(edge: StrataEdgeSpec): THREE.Mesh {
  const p0 = new THREE.Vector3(edge.sourceCoord.x, edge.sourceCoord.y, edge.sourceCoord.z);
  const p1 = new THREE.Vector3(edge.controlPoint.x, edge.controlPoint.y, edge.controlPoint.z);
  const p2 = new THREE.Vector3(edge.targetCoord.x, edge.targetCoord.y, edge.targetCoord.z);

  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  const tubeRadius = edge.isCrossLayer ? 1.6 : 1.2;
  const geometry = new THREE.TubeGeometry(curve, 24, tubeRadius, 8, false);

  const material = new THREE.MeshStandardMaterial({
    color: edge.colorHex,
    emissive: edge.colorHex,
    emissiveIntensity: edge.isCrossLayer ? 0.45 : 0.25,
    roughness: 0.3,
    metalness: 0.5,
    transparent: true,
    opacity: 0.85
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData = { edgeId: edge.edgeId, edge };
  return mesh;
}

/**
 * Builds 3D sphere node mesh with billboard label sprite.
 */
export function createNodeMeshGroup(node: StrataNodePosition): THREE.Group {
  const group = new THREE.Group();
  group.position.set(node.coord.x, node.coord.y, node.coord.z);

  // Core sphere
  const sphereGeom = new THREE.SphereGeometry(node.radius, 24, 24);
  const sphereMat = new THREE.MeshStandardMaterial({
    color: node.colorHex,
    emissive: node.colorHex,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.6
  });

  const sphereMesh = new THREE.Mesh(sphereGeom, sphereMat);
  sphereMesh.userData = { nodeId: node.nodeId, node };
  group.add(sphereMesh);

  // Outer glow ring
  const ringGeom = new THREE.RingGeometry(node.radius * 1.2, node.radius * 1.35, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: node.colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  const ringMesh = new THREE.Mesh(ringGeom, ringMat);
  group.add(ringMesh);

  // Floating billboard label sprite
  const sprite = createNodeSprite(node.emoji, node.name, node.colorHex);
  sprite.position.set(0, node.radius + 14, 0);
  group.add(sprite);

  group.userData = { nodeId: node.nodeId, node, sphereMesh };
  return group;
}
