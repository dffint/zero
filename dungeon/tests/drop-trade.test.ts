import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { DungeonRepository, type DungeonCommand, type GraphDriver } from "../src/db/queries";
import { InventoryDrawer } from "../src/ui/inventory-drawer";

beforeAll(() => {
  if (!customElements.get("inventory-drawer")) {
    customElements.define("inventory-drawer", InventoryDrawer);
  }
});

describe("Inventory DROP & TRADE Commands", () => {
  test("executeCommand dispatches DROP and TRADE Cypher mutations", async () => {
    const executed: Array<{ cypher: string; params?: Record<string, unknown> }> = [];
    const mockDriver: GraphDriver = {
      async query<T>(cypher: string, params?: Record<string, unknown>): Promise<T[]> {
        executed.push({ cypher, params });
        return [];
      },
    };

    const bus = new DungeonBus();
    const repo = new DungeonRepository(mockDriver, bus, "h0");

    // 1. DROP moves item from :CARRIES back to :IN_ZONE
    await repo.executeCommand({
      type: "DROP",
      label: "Drop Rusty Key",
      actorId: "h0",
      targetId: "k0",
    });

    expect(executed[0]!.cypher).toContain("DELETE rel");
    expect(executed[0]!.cypher).toContain("CREATE (item)-[:IN_ZONE");
    expect(executed[0]!.params).toEqual({ heroId: "h0", itemId: "k0" });

    // 2. TRADE transfers :CARRIES from actorId (h0) to recipientId (h1)
    await repo.executeCommand({
      type: "TRADE",
      label: "Give to Lyra",
      actorId: "h0",
      targetId: "k0",
      payload: { recipientId: "h1" },
    });

    expect(executed[1]!.cypher).toContain("DELETE rel");
    expect(executed[1]!.cypher).toContain("CREATE (recipient)-[:CARRIES]->(item)");
    expect(executed[1]!.params).toEqual({
      heroId: "h0",
      itemId: "k0",
      recipientId: "h1",
    });
  });

  test("<inventory-drawer> renders Drop and co-located Give buttons", async () => {
    const dispatched: DungeonCommand[] = [];

    const mockRepo = {
      getActiveHeroId: () => "h0",
      getInventory: async () => [
        { id: "k0", name: "Rusty Key", kind: "item", glb: "key.glb", state: "carried", slot: "" },
      ],
      getRoomState: async () => ({
        zone: { id: "z0", name: "Entry", x: 0, y: 0, width: 8, depth: 8, biome: "crypt" },
        exits: [],
        entities: [],
        teammates: [
          { id: "h1", name: "Lyra", kind: "npc", glb: "skeleton.glb", state: "rogue", slot: "north_east" },
        ],
        inventory: [],
        commands: [],
      }),
      executeCommand: async (cmd: DungeonCommand) => {
        dispatched.push(cmd);
      },
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const drawer = new InventoryDrawer();
    drawer.init(mockRepo, bus);
    document.body.appendChild(drawer);

    await drawer.refresh();

    const buttons = Array.from(drawer.querySelectorAll("button"));
    const labels = buttons.map((b) => b.textContent?.trim());

    expect(labels).toContain("Drop");
    expect(labels).toContain("Give → Lyra");

    // Click "Give → Lyra"
    const giveBtn = buttons.find((b) => b.textContent?.includes("Give → Lyra"))!;
    giveBtn.click();
    await Bun.sleep(0);

    expect(dispatched).toEqual([
      {
        type: "TRADE",
        label: "Give → Lyra",
        actorId: "h0",
        targetId: "k0",
        payload: { recipientId: "h1" },
      },
    ]);
  });
});
