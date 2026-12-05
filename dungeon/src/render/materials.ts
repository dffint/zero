import * as THREE from "three";

export interface BiomeTheme {
  wallBase: string;
  wallMortar: string;
  floorBase: string;
  floorMortar: string;
  ceilingBase: string;
  torchColor: number;
  pattern: "brick" | "cavern";
}

export const BIOME_THEMES: Record<string, BiomeTheme> = {
  crypt: {
    wallBase: "#4b4e54",
    wallMortar: "#222428",
    floorBase: "#34373c",
    floorMortar: "#1b1d20",
    ceilingBase: "#25272c",
    torchColor: 0xff944d,
    pattern: "brick",
  },
  mossy_ruins: {
    wallBase: "#495448",
    wallMortar: "#253324",
    floorBase: "#364035",
    floorMortar: "#1d261c",
    ceilingBase: "#242b23",
    torchColor: 0x9be564,
    pattern: "cavern",
  },
  obsidian_sanctum: {
    wallBase: "#2d2836",
    wallMortar: "#14111a",
    floorBase: "#221e29",
    floorMortar: "#3b1d2a",
    ceilingBase: "#17141d",
    torchColor: 0xff5733,
    pattern: "brick",
  },
};

export interface RoomMaterials {
  floorMat: THREE.Material;
  wallMat: THREE.Material;
  ceilingMat: THREE.Material;
  torchColor: number;
}

function createProceduralStoneTexture(baseHex: string, mortarHex: string): THREE.Texture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.09)";
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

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

function makeMaterial(baseHex: string, mortarHex: string): THREE.Material {
  const tex = createProceduralStoneTexture(baseHex, mortarHex);
  return new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : 0x555860,
    map: tex,
    bumpMap: tex,
    bumpScale: 0.04,
    roughness: 0.85,
    metalness: 0.05,
  });
}

export function createDungeonMaterials(biome = "crypt"): RoomMaterials {
  const theme = BIOME_THEMES[biome] ?? BIOME_THEMES.crypt;

  const wallMat = makeMaterial(theme.wallBase, theme.wallMortar);
  const floorMat = makeMaterial(theme.floorBase, theme.floorMortar);
  const ceilingMat = makeMaterial(theme.ceilingBase, theme.wallMortar);

  return {
    floorMat,
    wallMat,
    ceilingMat,
    torchColor: theme.torchColor,
  };
}
