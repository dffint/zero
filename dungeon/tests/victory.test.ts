import { beforeAll, describe, expect, test } from "bun:test";
import * as THREE from "three";
import { DungeonBus } from "../src/bus";
import { DungeonRepository, type GraphDriver, type RoomState } from "../src/db/queries";
import { buildRoomGroup, disposeRoomGroup } from "../src/render/room-builder";
import { VictoryOverlay } from "../src/ui/victory-overlay";

beforeAll(() => {
  if (!customElements.get("victory-overlay")) {
    customElements.define("victory-overlay", VictoryOverlay);
  }
});

describe("Co-Op Exit Portal & <victory-overlay>", () => {
  test("renders a glowing exit portal dais when zone.isExit is true", () => {
    const mat = new THREE.MeshStandardMaterial();
    const mats = { wallMat: mat, floorMat: mat, ceilingMat: mat, torchColor: 0xffffff };

    const normalRoom: RoomState = {
      zone: { id: "z0", name: "Entry", x: 0, y: 0, width: 8, depth: 8, biome: "crypt", isExit: false },
      exits: [],
      entities: [],
      teammates: [],
      inventory: [],
      commands: [],
    };

    const exitRoom: RoomState = {
      ...normalRoom,
      zone: { ...normalRoom.zone, id: "z5", name: "Exit Sanctum", isExit: true },
    };

    const normalGroup = buildRoomGroup(normalRoom, mats);
    expect(normalGroup.getObjectByName("exit_portal_dais")).toBeUndefined();
    disposeRoomGroup(normalGroup);

    const exitGroup = buildRoomGroup(exitRoom, mats);
    expect(exitGroup.getObjectByName("exit_portal_dais")).toBeDefined();
    disposeRoomGroup(exitGroup);
  });

  test("<victory-overlay> stays hidden until checkLevelEscaped() returns true", async () => {
    let escaped = false;
    const mockRepo = {
      checkLevelEscaped: async () => escaped,
      getTeamRoster: async () => [
        { id: "h0", name: "Aric", role: "fighter", zoneId: "z5", zoneName: "Exit Sanctum", hp: 20, maxHp: 20 },
        { id: "h1", name: "Lyra", role: "rogue", zoneId: "z5", zoneName: "Exit Sanctum", hp: 14, maxHp: 14 },
      ],
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const overlay = new VictoryOverlay();
    overlay.init(mockRepo, bus, () => {});
    document.body.appendChild(overlay);

    // 1. Not all heroes at exit yet -> hidden
    await overlay.refresh();
    expect(overlay.hasAttribute("open")).toBe(false);

    // 2. All heroes reach exit -> opens victory modal with roster summary
    escaped = true;
    bus.emitStateChanged("hero-moved");
    await Bun.sleep(0);

    expect(overlay.hasAttribute("open")).toBe(true);
    expect(overlay.textContent).toContain("Party Escaped!");
    expect(overlay.textContent).toContain("Aric");
    expect(overlay.textContent).toContain("Lyra");

    // 3. User clicks 'X' cancel button to skip descending to next floor
    const closeBtn = overlay.querySelector<HTMLButtonElement>("#close-victory-btn");
    expect(closeBtn).toBeDefined();
    expect(closeBtn?.textContent).toBe("✕");

    closeBtn?.click();
    expect(overlay.hasAttribute("open")).toBe(false);

    // 4. Subsequent state changes on the same floor do not reopen the dismissed modal
    bus.emitStateChanged("hero-moved");
    await Bun.sleep(0);
    expect(overlay.hasAttribute("open")).toBe(false);

    // 5. Loading a new level resets dismissal
    bus.emitStateChanged("level-loaded");
    await Bun.sleep(0);
    // Since escaped is still true here, level-loaded re-renders
    expect(overlay.hasAttribute("open")).toBe(true);

    // 6. Escape key dismisses modal
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(overlay.hasAttribute("open")).toBe(false);
  });
});
