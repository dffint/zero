import * as THREE from "three";

export interface RoomMaterials {
  floorMat: THREE.Material;
  wallMat: THREE.Material;
}

function createProceduralStoneTexture(baseHex: string, mortarHex: string): THREE.Texture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Base stone fill
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stone grain noise
  for (let i = 0; i < 3500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.09)";
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  // Running-bond stone block mortar lines
  ctx.strokeStyle = mortarHex;
  ctx.lineWidth = 3;
  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();

    const offset = (r % 2) * 64;
    for (let c = 0; c < 2; c++) {
      const x = (c * 128 + offset) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

export function createDungeonMaterials(biome = "stone"): RoomMaterials {
  const isCrypt = biome === "stone";
  const wallTex = createProceduralStoneTexture(isCrypt ? "#4b4e54" : "#5a4d41", "#222428");
  const floorTex = createProceduralStoneTexture("#34373c", "#1b1d20");

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallTex ? 0xffffff : 0x555860,
    map: wallTex,
    bumpMap: wallTex,
    bumpScale: 0.04,
    roughness: 0.85,
    metalness: 0.05,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    color: floorTex ? 0xffffff : 0x383b40,
    map: floorTex,
    bumpMap: floorTex,
    bumpScale: 0.03,
    roughness: 0.9,
    metalness: 0.05,
  });

  return { floorMat, wallMat };
}
