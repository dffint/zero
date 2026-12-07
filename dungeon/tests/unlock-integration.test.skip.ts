import { describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { DungeonRepository } from "../src/db/queries";
import { RelateWasmDriver } from "../src/db/relate-driver";

describe("RelateWasm Unlock Integration", () => {
  test("unlocks a locked exit and consumes the carried key in RelateDB", async () => {
    const seedCypher = `
      CREATE (z0:Zone {id: 'z0', name: 'Entry', x: 0, y: 0, width: 8, depth: 8, biome: 'crypt', visited: true, isExit: false})
      CREATE (z1:Zone {id: 'z1', name: 'Vault', x: 0, y: -1, width: 8, depth: 8, biome: 'crypt', visited: false, isExit: true})
      CREATE (z0)-[:CONNECTS_TO {type: 'wooden_door', locked: true}]->(z1)
      CREATE (h0:Hero {id: 'h0', name: 'Aric', role: 'fighter', glb: 'skeleton.glb', hp: 20, maxHp: 20})
      CREATE (h0)-[:IN_ZONE {slot: 'center'}]->(z0)
      CREATE (k0:Entity {id: 'k0', name: 'Rusty Key', kind: 'item', glb: 'key.glb', state: 'carried'})
      CREATE (h0)-[:CARRIES]->(k0);
    `;

    const driver = await RelateWasmDriver.create(seedCypher);
    const repo = new DungeonRepository(driver, new DungeonBus(), "h0");

    // Before unlock: exit is locked, inventory has 1 key
    let state = await repo.getRoomState("h0");
    expect(state.exits[0]!.locked).toBe(true);
    expect(await repo.getInventory("h0")).toHaveLength(1);

    // Execute UNLOCK command
    await repo.executeCommand({
      type: "UNLOCK",
      label: "Unlock North",
      actorId: "h0",
      targetId: "z1",
    });

    // After unlock: exit is unlocked and key is consumed
    state = await repo.getRoomState("h0");
    expect(state.exits[0]!.locked).toBe(false);
    expect(await repo.getInventory("h0")).toHaveLength(0);
  });
});
