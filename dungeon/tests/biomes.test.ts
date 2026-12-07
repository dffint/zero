import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { generateDungeon } from "../src/gen/layout";
import { createDungeonMaterials } from "../src/render/materials";
import { buildRoomGroup, disposeRoomGroup } from "../src/render/room-builder";
import type { RoomState } from "../src/db/queries";

describe("Multi-Biome Generation & Materials", () => {
  test("assigns depth-based biomes across generated zones", () => {
    const dungeon = generateDungeon("biome-depth-seed", 12);

    // Starting room at (0, 0) is always 'crypt'
    expect(dungeon.zones[0]!.biome).toBe("crypt");

    // Every zone uses one of our valid biome keys
    const validBiomes = new Set(["crypt", "mossy_ruins", "obsidian_sanctum"]);
    for (const z of dungeon.zones) {
      expect(validBiomes.has(z.biome)).toBe(true);
    }

    // With 12 rooms, we should progress beyond 'crypt' into deeper biomes
    const distinctBiomes = new Set(dungeon.zones.map((z) => z.biome));
    expect(distinctBiomes.size).toBeGreaterThan(1);
  });

  test("produces distinct floor, wall, ceiling materials and torch colors per biome", () => {
    const crypt = createDungeonMaterials("crypt");
    const ruins = createDungeonMaterials("mossy_ruins");
    const sanctum = createDungeonMaterials("obsidian_sanctum");

    expect(crypt.ceilingMat).toBeDefined();
    expect(crypt.torchColor).not.toBe(ruins.torchColor);
    expect(ruins.torchColor).not.toBe(sanctum.torchColor);

    // Unknown biome falls back cleanly to crypt palette
    const fallback = createDungeonMaterials("unknown_biome");
    expect(fallback.torchColor).toBe(crypt.torchColor);
  });

  test("applies ceilingMat to ceiling, wallMat to walls, and floorMat to floor tiles", () => {
    const mats = createDungeonMaterials("obsidian_sanctum");
    const state: RoomState = {
      zone: { id: "z5", name: "Deep Vault", x: 3, y: -2, width: 8, depth: 8, biome: "obsidian_sanctum" },
      exits: [],
      entities: [],
    };

    const group = buildRoomGroup(state, mats);

    const floorTile = group.getObjectByName("floor_tile_0_0") as THREE.Mesh;
    const northWall = group.getObjectByName("wall_N_solid") as THREE.Mesh;
    const ceiling = group.getObjectByName("ceiling") as THREE.Mesh;

    expect(floorTile.material).toBe(mats.floorMat);
    expect(northWall.material).toBe(mats.wallMat);
    expect(ceiling.material).toBe(mats.ceilingMat);

    disposeRoomGroup(group);
  });
});
