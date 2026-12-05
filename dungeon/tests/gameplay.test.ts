import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { DungeonRepository, type GraphDriver, type RoomState } from "../src/db/queries";
import { ActionPalette } from "../src/ui/action-palette";

beforeAll(() => {
  if (!customElements.get("action-palette")) {
    customElements.define("action-palette", ActionPalette);
  }
});

describe("Phase 3: Gameplay Queries & <action-palette>", () => {
  test("executes Cypher mutations and emits state-changed on the bus", async () => {
    const executed: Array<{ cypher: string; params?: Record<string, unknown> }> = [];
    const mockDriver: GraphDriver = {
      async query<T>(cypher: string, params?: Record<string, unknown>): Promise<T[]> {
        executed.push({ cypher, params });
        return [];
      },
    };

    const bus = new DungeonBus();
    const repo = new DungeonRepository(mockDriver, bus);

    let eventCount = 0;
    bus.addEventListener("state-changed", () => eventCount++);

    await repo.movePlayer("z1");

    expect(executed).toHaveLength(1);
    expect(executed[0]!.cypher).toContain("DELETE rel");
    expect(executed[0]!.cypher).toContain("CREATE (h)-[:IN_ZONE]->(target)");
    expect(executed[0]!.params).toEqual({ activeHeroId: "h0", targetZoneId: "z1" });
    expect(eventCount).toBe(1);
  });

  test("renders directional exits & entity actions, and triggers move on click", async () => {
    const mockState: RoomState = {
      zone: { id: "z0", name: "Entry Chamber", x: 0, y: 0, width: 10, depth: 10, biome: "stone" },
      exits: [
        { targetId: "z1", type: "wooden_door", locked: false, dx: 0, dy: -1 },
        { targetId: "z2", type: "archway", locked: true, dx: 1, dy: 0 },
      ],
      entities: [
        { id: "n0", name: "Skeleton Guard", kind: "npc", glb: "skeleton.glb", state: "idle", slot: "center" },
      ],
      teammates: [],
      commands: [
        { type: "MOVE", label: "Move North (wooden_door)", actorId: "h0", targetId: "z1" },
        { type: "UNLOCK", label: "Move East [Locked]", actorId: "h0", targetId: "z2", disabled: true },
        { type: "INTERACT", label: "Interact: Skeleton Guard (idle)", actorId: "h0", targetId: "n0" },
      ],
    };

    let executedCmd: any = null;
    const mockRepo = {
      getRoomState: async () => mockState,
      executeCommand: async (cmd: any) => {
        executedCmd = cmd;
      },
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const palette = new ActionPalette();
    palette.init(mockRepo, bus);
    document.body.appendChild(palette);

    await palette.refresh();

    const buttons = Array.from(palette.querySelectorAll("button"));
    const labels = buttons.map((b) => b.textContent?.trim());

    expect(labels).toContain("Move North (wooden_door)");
    expect(labels).toContain("Move East [Locked]");
    expect(labels).toContain("Interact: Skeleton Guard (idle)");

    // Locked exit button should be disabled
    const eastBtn = buttons.find((b) => b.textContent?.includes("Move East"))!;
    expect(eastBtn.disabled).toBe(true);

    // Clicking unlocked North exit calls executeCommand
    const northBtn = buttons.find((b) => b.textContent?.includes("Move North"))!;
    northBtn.click();
    await Bun.sleep(0);

    expect(executedCmd).toEqual({ type: "MOVE", label: "Move North (wooden_door)", actorId: "h0", targetId: "z1" });
  });
});
