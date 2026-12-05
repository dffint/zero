import * as THREE from "three";

export interface RoomMaterials {
  floorMat: THREE.Material;
  wallMat: THREE.Material;
  ceilingMat: THREE.Material;
  torchColor: number;
}

interface BiomeTheme {
  wallBase: string;
  wallMortar: string;
  wallFallbackHex: number;
  floorBase: string;
  floorMortar: string;
  floorFallbackHex: number;
  ceilingBase: string;
  ceilingMortar: string;
  ceilingFallbackHex: number;
  torchColor: number;
  pattern: "brick" | "cavern";
}

const BIOME_THEMES: Record<string, BiomeTheme> = {
  crypt: {
    wallBase: "#4b4e54",
    wallMortar: "#222428",
    wallFallbackHex: 0x4b4e54,
    floorBase: "#34373c",
    floorMortar: "#1b1d20",
    floorFallbackHex: 0x34373c,
    ceilingBase: "#24262b",
    ceilingMortar: "#141518",
    ceilingFallbackHex: 0x24262b,
    torchColor: 0xff944d,
    pattern: "brick",
  },
  mossy_ruins: {
    wallBase: "#495448",
    wallMortar: "#243322",
    wallFallbackHex: 0x495448,
    floorBase: "#354034",
    floorMortar: "#1c261b",
    floorFallbackHex: 0x354034,
    ceilingBase: "#222921",
    ceilingMortar: "#131712",
    ceilingFallbackHex: 0x222921,
    torchColor: 0x8ee86b,
    pattern: "cavern",
  },
  obsidian_sanctum: {
    wallBase: "#2d2836",
    wallMortar: "#14111a",
    wallFallbackHex: 0x2d2836,
    floorBase: "#211d29",
    floorMortar: "#421c2c",
    floorFallbackHex: 0x211d29,
    ceilingBase: "#16131c",
    ceilingMortar: "#0d0b12",
    ceilingFallbackHex: 0x16131c,
    torchColor: 0xff5238,
    pattern: "brick",
  },
};

function createProceduralSurfaceTexture(
  baseHex: string,
  mortarHex: string,
  pattern: "brick" | "cavern",
  repeatX = 2,
  repeatY = 2
): THREE.Texture | null {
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
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.1)";
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = mortarHex;
  ctx.lineWidth = 3;

  if (pattern === "brick") {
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
  } else {
    for (let i = 0; i < 18; i++) {
      let cx = Math.random() * 256;
      let cy = Math.random() * 256;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let seg = 0; seg < 4; seg++) {
        cx += (Math.random() - 0.5) * 70;
        cy += (Math.random() - 0.5) * 70;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function makeMaterial(baseHex: string, mortarHex: string, fallbackHex: number, pattern: "brick" | "cavern", repeatX = 2, repeatY = 2): THREE.Material {
  const tex = createProceduralSurfaceTexture(baseHex, mortarHex, pattern, repeatX, repeatY);
  return new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : fallbackHex,
    map: tex,
    bumpMap: tex,
    bumpScale: 0.045,
    roughness: 0.85,
    metalness: 0.05,
  });
}

export function createDungeonMaterials(biome = "crypt"): RoomMaterials {
  const theme = BIOME_THEMES[biome] ?? BIOME_THEMES.crypt!;

  const wallMat = makeMaterial(theme.wallBase, theme.wallMortar, theme.wallFallbackHex, theme.pattern, 2, 2);
  const floorMat = makeMaterial(theme.floorBase, theme.floorMortar, theme.floorFallbackHex, theme.pattern, 1, 1);
  const ceilingMat = makeMaterial(theme.ceilingBase, theme.ceilingMortar, theme.ceilingFallbackHex, theme.pattern, 3, 3);

  return {
    floorMat,
    wallMat,
    ceilingMat,
    torchColor: theme.torchColor,
  };
}
