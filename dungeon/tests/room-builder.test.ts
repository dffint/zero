import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { buildRoomGroup, disposeRoomGroup, resolveSlotPosition } from "../src/render/room-builder";
import type { RoomState } from "../src/db/queries";

describe("Phase 4: Modular Tile-Based 3D Room Builder", () => {
  const sampleState: RoomState = {
    zone: { id: "z0", name: "Entry Hall", x: 0, y: 0, width: 10, depth: 12, biome: "stone" },
    exits: [
      { targetId: "z1", type: "wooden_door", locked: false, dx: 0, dy: -1 }, // North exit
    ],
    entities: [],
  };

  test("builds a 2x2 grid of floor tiles, ceiling, and corner pillars", () => {
    const mat = new THREE.MeshStandardMaterial();
    const group = buildRoomGroup(sampleState, { wallMat: mat, floorMat: mat });

    const names = group.children.map((c) => c.name);
    const floorTiles = names.filter((n) => n.startsWith("floor_tile_"));

    // 10x12 room with 2x2 tiles = 5 * 6 = 30 tiles
    expect(floorTiles).toHaveLength(30);
    expect(names).toContain("ceiling");

    // Four corner pillars
    expect(names).toContain("pillar_NW");
    expect(names).toContain("pillar_NE");
    expect(names).toContain("pillar_SW");
    expect(names).toContain("pillar_SE");

    disposeRoomGroup(group);
  });

  test("cuts a doorway in walls with exits and builds solid walls elsewhere", () => {
    const mat = new THREE.MeshStandardMaterial();
    const group = buildRoomGroup(sampleState, { wallMat: mat, floorMat: mat });

    const names = group.children.map((c) => c.name);

    // North wall (dx: 0, dy: -1) has an exit -> split into left, right, and lintel
    expect(names).toContain("wall_N_left");
    expect(names).toContain("wall_N_right");
    expect(names).toContain("wall_N_lintel");
    expect(names).not.toContain("wall_N_solid");

    // South, East, and West walls have no exits -> solid
    expect(names).toContain("wall_S_solid");
    expect(names).toContain("wall_E_solid");
    expect(names).toContain("wall_W_solid");

    disposeRoomGroup(group);
  });

  test("resolves entity slots safely inside room floor dimensions", () => {
    const width = 10;
    const depth = 12;

    const center = resolveSlotPosition("center", width, depth);
    expect(center.x).toBe(0);
    expect(center.z).toBe(0);

    const ne = resolveSlotPosition("north_east", width, depth);
    expect(Math.abs(ne.x)).toBeLessThan(width / 2);
    expect(Math.abs(ne.z)).toBeLessThan(depth / 2);
    expect(ne.x).toBeGreaterThan(0);
    expect(ne.z).toBeLessThan(0);

    const sw = resolveSlotPosition("south_west", width, depth);
    expect(sw.x).toBeLessThan(0);
    expect(sw.z).toBeGreaterThan(0);

    const nw = resolveSlotPosition("north_west", width, depth);
    expect(nw.x).toBeLessThan(0);
    expect(nw.z).toBeLessThan(0);

    const se = resolveSlotPosition("south_east", width, depth);
    expect(se.x).toBeGreaterThan(0);
    expect(se.z).toBeGreaterThan(0);
  });
});
