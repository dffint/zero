import { beforeAll, describe, expect, test } from "bun:test";
import * as THREE from "three";
import { DungeonBus } from "../src/bus";
import { generateDungeon } from "../src/gen/layout";
import { DungeonRepository, type GraphDriver, type RoomState } from "../src/db/queries";
import { buildRoomGroup, disposeRoomGroup } from "../src/render/room-builder";
import { ActionPalette } from "../src/ui/action-palette";
import { InventoryDrawer } from "../src/ui/inventory-drawer";

beforeAll(() => {
  if (!customElements.get("action-palette")) {
    customElements.define("action-palette", ActionPalette);
  }
  if (!customElements.get("inventory-drawer")) {
    customElements.define("inventory-drawer", InventoryDrawer);
  }
});

describe("Keys, Locked Doors & <inventory-drawer>", () => {
  test("generator spawns a key item and a locked exit", () => {
    const dungeon = generateDungeon("lock-seed-01", 6);
    const keys = dungeon.entities.filter((e) => e.kind === "item");
    const lockedDoors = dungeon.connections.filter((c) => c.locked);

    expect(keys.length).toBeGreaterThanOrEqual(1);
    expect(keys[0]!.glb).toBe("key.glb");
    expect(lockedDoors.length).toBeGreaterThanOrEqual(1);
  });

  test("renders a physical door mesh inside locked doorways", () => {
    const mat = new THREE.MeshStandardMaterial();
    const state: RoomState = {
      zone: { id: "z0", name: "Entry", x: 0, y: 0, width: 8, depth: 8, biome: "crypt" },
      exits: [{ targetId: "z1", type: "wooden_door", locked: true, dx: 0, dy: -1 }],
      entities: [],
    };

    const group = buildRoomGroup(state, {
      wallMat: mat,
      floorMat: mat,
      ceilingMat: mat,
      torchColor: 0xffffff,
    });

    expect(group.getObjectByName("door_N_locked")).toBeDefined();
    disposeRoomGroup(group);
  });

  test("shows 'Take' for items and enables 'Unlock' only when carrying a key", async () => {
    const stateWithoutKey = {
      zone: { id: "z0", name: "Entry", x: 0, y: 0, width: 8, depth: 8, biome: "crypt" },
      exits: [{ targetId: "z1", type: "wooden_door", locked: true, dx: 0, dy: -1 }],
      entities: [
        { id: "k0", name: "Rusty Key", kind: "item", glb: "key.glb", state: "floor", slot: "south_west" },
      ],
      inventory: [],
      teammates: [],
      commands: [
        { type: "UNLOCK", label: "Unlock North", actorId: "h0", targetId: "z1", disabled: true },
        { type: "TAKE", label: "Take: Rusty Key", actorId: "h0", targetId: "k0" },
      ],
    };

    let executedCmd: any = null;

    const mockRepo = {
      getRoomState: async () => stateWithoutKey,
      executeCommand: async (cmd: any) => { executedCmd = cmd; },
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const palette = new ActionPalette();
    palette.init(mockRepo, bus);
    document.body.appendChild(palette);

    // 1. Without key: North exit is disabled [Locked], Take Rusty Key is shown
    await palette.refresh();
    let labels = Array.from(palette.querySelectorAll("button")).map((b) => b.textContent?.trim());
    expect(labels).toContain("Take: Rusty Key");
    expect(labels).toContain("Unlock North");

    const takeBtn = Array.from(palette.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Take: Rusty Key")
    )!;
    takeBtn.click();
    await Bun.sleep(0);
    expect(executedCmd?.type).toBe("TAKE");
    expect(executedCmd?.targetId).toBe("k0");

    // 2. With key in inventory: Unlock North button appears and triggers unlockExit
    stateWithoutKey.commands = [
      { type: "UNLOCK", label: "Unlock North", actorId: "h0", targetId: "z1", disabled: false },
    ];
    await palette.refresh();

    const unlockBtn = Array.from(palette.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Unlock North")
    )!;
    expect(unlockBtn).toBeDefined();
    unlockBtn.click();
    await Bun.sleep(0);
    expect(executedCmd?.type).toBe("UNLOCK");
    expect(executedCmd?.targetId).toBe("z1");
  });

  test("<inventory-drawer> renders carried items and toggles open/closed", async () => {
    const mockRepo = {
      getActiveHeroId: () => "h0",
      getInventory: async () => [
        { id: "k0", name: "Rusty Key", kind: "item", glb: "key.glb", state: "carried", slot: "" },
      ],
      getRoomState: async () => ({
        zone: { id: "z0", name: "Entry", x: 0, y: 0, width: 8, depth: 8, biome: "crypt" },
        exits: [],
        entities: [],
        teammates: [],
        inventory: [],
        commands: [],
      }),
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const drawer = new InventoryDrawer();
    drawer.init(mockRepo, bus);
    document.body.appendChild(drawer);

    await drawer.refresh();
    expect(drawer.textContent).toContain("Rusty Key");
    expect(drawer.hasAttribute("open")).toBe(false);

    drawer.querySelector("button")?.click();
    expect(drawer.hasAttribute("open")).toBe(true);
  });
});
