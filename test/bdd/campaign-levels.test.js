import { describe, it, expect, beforeAll } from "bun:test";
import { RelateWasmClient } from "../../src/db/relate-wasm-client.js";
import { ActionResolver } from "../../src/core/action-resolver.js";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";
import level04 from "../../levels/level-04.json";
import level05 from "../../levels/level-05.json";
import level06 from "../../levels/level-06.json";
import level07 from "../../levels/level-07.json";

describe("BDD Campaign Level Solvability & State Invariants", () => {
  let client;

  beforeAll(async () => {
    client = new RelateWasmClient();
    await client.init();
  });

  async function step(animalName, predicate) {
    const snapshot = await client.fetchFullGraph();
    const animal = snapshot.nodes.find(n => n.props?.name === animalName);
    if (!animal) throw new Error(`Animal ${animalName} not found`);
    const { actions } = ActionResolver.resolve(animal, snapshot);
    const action = actions.find(predicate);
    if (!action) {
      throw new Error(`No matching action for ${animalName}. Available: ${JSON.stringify(actions.map(a => a.label || a.verb))}`);
    }
    await client.query(action.cypher);
    return action;
  }

  async function assertAllEscaped(expectedCount) {
    const snapshot = await client.fetchFullGraph();
    const animals = snapshot.nodes.filter(n =>
      Array.isArray(n.labels) ? n.labels.includes("Animal") : n.labels === "Animal"
    );
    expect(animals.length).toBe(expectedCount);
    expect(animals.every(a => a.props?.escaped === true)).toBe(true);
  }

  it("Campaign Levels 1 through 7 seeds load and pass invariant checks", async () => {
    const levels = [level01, level02, level03, level04, level05, level06, level07];
    for (const lvl of levels) {
      await client.executeBatch(lvl.cypherSeed);
      const snapshot = await client.fetchFullGraph();
      expect(snapshot.nodes.length).toBeGreaterThan(0);
      expect(snapshot.edges.length).toBeGreaterThan(0);

      const animals = snapshot.nodes.filter(n =>
        Array.isArray(n.labels) ? n.labels.includes("Animal") : n.labels === "Animal"
      );
      expect(animals.length).toBeGreaterThan(0);

      const zones = snapshot.nodes.filter(n =>
        Array.isArray(n.labels) ? n.labels.includes("Zone") : n.labels === "Zone"
      );
      const exitZones = zones.filter(z => z.props?.isExit);
      expect(exitZones.length).toBeGreaterThan(0);
    }
  });

  it("Level 1: The Touch Tank Heist executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level01.cypherSeed);

    // 1. Inky moves Touch Tank -> Main Plaza
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    // 2. Inky takes Keycard in Main Plaza
    await step("Inky", a => a.verb === "TAKE" && a.itemName === "Keycard");
    // 3. Inky unlocks Primate Enclosure
    await step("Inky", a => a.verb === "UNLOCK" && (a.targetZoneName === "Primate Enclosure" || a.edgeProps?.gateId === "north_gate"));
    // 4. Milo moves Primate Enclosure -> Main Plaza
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    // 5. Inky unlocks Service Exit
    await step("Inky", a => a.verb === "UNLOCK" && (a.targetZoneName === "Service Exit" || a.edgeProps?.gateId === "exit_gate"));
    // 6. Milo moves Main Plaza -> Service Exit
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 7. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");
    // 8. Inky moves Main Plaza -> Service Exit
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 9. Inky escapes
    await step("Inky", a => a.verb === "ESCAPE");

    await assertAllEscaped(2);
  });

  it("Level 2: The Lockbox Infiltration executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level02.cypherSeed);

    // 1. Bandit cracks Wall Safe using lockpick trait
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "Wall Safe");
    // 2. Bandit takes Keycard in Security Office
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "Keycard");
    // 3. Bandit moves Security Office -> Central Hall
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Central Hall");
    // 4. Bandit unlocks Service Exit
    await step("Bandit", a => a.verb === "UNLOCK" && a.targetZoneName === "Service Exit");
    // 5. Bandit moves Central Hall -> Service Exit
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 6. Bandit escapes
    await step("Bandit", a => a.verb === "ESCAPE");
    // 7. Milo moves Primate Enclosure -> Central Hall
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Central Hall");
    // 8. Milo moves Central Hall -> Service Exit
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 9. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");

    await assertAllEscaped(2);
  });

  it("Level 3: Food Court Barter executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level03.cypherSeed);

    // 1. Bandit cracks Padlocked Fridge in Kitchen
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "Padlocked Fridge");
    // 2. Bandit takes Fish in Kitchen
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "Fish");
    // 3. Bandit moves Kitchen -> Food Court
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Food Court");
    // 4. Bandit trades Fish to Waddles for Keycard
    await step("Bandit", a => a.verb === "TRADE" && a.partnerName === "Waddles");
    // 5. Bandit unlocks Service Exit
    await step("Bandit", a => a.verb === "UNLOCK" && a.targetZoneName === "Service Exit");
    // 6. Bandit moves Food Court -> Service Exit
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 7. Bandit escapes
    await step("Bandit", a => a.verb === "ESCAPE");
    // 8. Inky moves Touch Tank -> Food Court
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Food Court");
    // 9. Inky moves Food Court -> Service Exit
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 10. Inky escapes
    await step("Inky", a => a.verb === "ESCAPE");
    // 11. Waddles moves Food Court -> Service Exit
    await step("Waddles", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 12. Waddles escapes
    await step("Waddles", a => a.verb === "ESCAPE");

    await assertAllEscaped(3);
  });

  it("Level 4: The Token Vending Machine executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level04.cypherSeed);

    // 1. Bandit cracks Wall Safe in Security Office
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "Wall Safe");
    // 2. Bandit takes Token in Security Office
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "Token");
    // 3. Bandit moves Security Office -> Vending Plaza
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Vending Plaza");
    // 4. Bandit unlocks Vending Machine using Token
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "Vending Machine");
    // 5. Bandit takes Peanuts in Vending Plaza
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "Peanuts");
    // 6. Bandit moves Vending Plaza -> Elephant Habitat
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Elephant Habitat");
    // 7. Bandit trades Peanuts to Ellie for Keycard
    await step("Bandit", a => a.verb === "TRADE" && a.partnerName === "Ellie");
    // 8. Bandit moves Elephant Habitat -> Vending Plaza
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Vending Plaza");
    // 9. Bandit unlocks Service Exit using Keycard
    await step("Bandit", a => a.verb === "UNLOCK" && a.targetZoneName === "Service Exit");
    // 10. Bandit moves Vending Plaza -> Service Exit
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 11. Bandit escapes
    await step("Bandit", a => a.verb === "ESCAPE");
    // 12. Milo moves Vending Plaza -> Service Exit
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 13. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");
    // 14. Ellie moves Elephant Habitat -> Vending Plaza
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Vending Plaza");
    // 15. Ellie moves Vending Plaza -> Service Exit
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 16. Ellie escapes
    await step("Ellie", a => a.verb === "ESCAPE");

    await assertAllEscaped(3);
  });

  it("Level 5: Dual Valve Syndicate executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level05.cypherSeed);

    // 1. Milo moves Jungle Canopy -> Maintenance Plaza
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Maintenance Plaza");
    // 2. Ellie smashes Water Reservoir valve using heavy trait
    await step("Ellie", a => a.verb === "UNLOCK" && a.targetZoneName === "Water Reservoir");
    // 3. Inky swims Maintenance Plaza -> Water Reservoir
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Water Reservoir");
    // 4. Inky takes Keycard in Water Reservoir
    await step("Inky", a => a.verb === "TAKE" && a.itemName === "Keycard");
    // 5. Inky swims Water Reservoir -> Maintenance Plaza
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Maintenance Plaza");
    // 6. Inky unlocks Service Exit using Keycard
    await step("Inky", a => a.verb === "UNLOCK" && a.targetZoneName === "Service Exit");
    // 7. Inky moves Maintenance Plaza -> Service Exit
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 8. Inky escapes
    await step("Inky", a => a.verb === "ESCAPE");
    // 9. Milo moves Maintenance Plaza -> Service Exit
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 10. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");
    // 11. Ellie moves Maintenance Plaza -> Service Exit
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
    // 12. Ellie escapes
    await step("Ellie", a => a.verb === "ESCAPE");

    await assertAllEscaped(3);
  });

  it("Level 6: The Divided Enclosures executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level06.cypherSeed);

    // 1. Bandit cracks Wall Safe in Security Sump
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "Wall Safe");
    // 2. Bandit takes East Key
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "East Key");
    // 3. Bandit moves Security Sump -> West Hub
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "West Hub");
    // 4. Bandit moves West Hub -> Grand Nexus
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Grand Nexus");
    // 5. Bandit unlocks East Hub using East Key
    await step("Bandit", a => a.verb === "UNLOCK" && a.targetZoneName === "East Hub");
    // 6. Inky moves Submerged Basin -> West Hub
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "West Hub");
    // 7. Inky moves West Hub -> Grand Nexus
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Grand Nexus");
    // 8. Ellie smashes Storage Crate using heavy trait
    await step("Ellie", a => a.verb === "UNLOCK" && a.containerName === "Storage Crate");
    // 9. Ellie takes Exit Keycard
    await step("Ellie", a => a.verb === "TAKE" && a.itemName === "Exit Keycard");
    // 10. Ellie moves Machine Yard -> East Hub
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "East Hub");
    // 11. Ellie moves East Hub -> Grand Nexus
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Grand Nexus");
    // 12. Ellie unlocks Perimeter Exit using Exit Keycard
    await step("Ellie", a => a.verb === "UNLOCK" && a.targetZoneName === "Perimeter Exit");
    // 13. Bandit moves Grand Nexus -> Perimeter Exit
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Perimeter Exit");
    // 14. Bandit escapes
    await step("Bandit", a => a.verb === "ESCAPE");
    // 15. Inky moves Grand Nexus -> Perimeter Exit
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Perimeter Exit");
    // 16. Inky escapes
    await step("Inky", a => a.verb === "ESCAPE");
    // 17. Ellie moves Grand Nexus -> Perimeter Exit
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Perimeter Exit");
    // 18. Ellie escapes
    await step("Ellie", a => a.verb === "ESCAPE");
    // 19. Milo moves Canopy Treetops -> East Hub
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "East Hub");
    // 20. Milo moves East Hub -> Grand Nexus
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Grand Nexus");
    // 21. Milo moves Grand Nexus -> Perimeter Exit
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Perimeter Exit");
    // 22. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");

    await assertAllEscaped(4);
  });

  it("Level 7: The Grand Zoo Breakout executes end-to-end to full squad freedom", async () => {
    await client.executeBatch(level07.cypherSeed);

    // Verify Bandit in Central Plaza CANNOT traverse to Heavy Vault while heavy grate is locked
    const initialGraph = await client.fetchFullGraph();
    const bandit = initialGraph.nodes.find(n => n.props?.name === "Bandit");
    const banditInitialActions = ActionResolver.resolve(bandit, initialGraph).actions;
    expect(banditInitialActions.some(a => a.verb === "TRAVERSE" && a.targetZoneName === "Heavy Vault")).toBe(false);

    // 1. Inky moves Flooded Tunnel -> Central Plaza
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Central Plaza");
    // 2. Inky moves Central Plaza -> Gatehouse
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Gatehouse");
    // 3. Milo moves Primate Aviary -> Surveillance Booth
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Surveillance Booth");
    // 4. Milo moves Surveillance Booth -> Central Plaza
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Central Plaza");
    // 5. Milo moves Central Plaza -> Gatehouse
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Gatehouse");
    // 6. Ellie smashes Heavy Vault lock using heavy trait
    await step("Ellie", a => a.verb === "UNLOCK" && a.targetZoneName === "Heavy Vault");
    // 7. Bandit moves Central Plaza -> Heavy Vault
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Heavy Vault");
    // 8. Bandit cracks High-Security Safe using lockpick trait
    await step("Bandit", a => a.verb === "UNLOCK" && a.containerName === "High-Security Safe");
    // 9. Bandit takes Master Keycard
    await step("Bandit", a => a.verb === "TAKE" && a.itemName === "Master Keycard");
    // 10. Bandit moves Heavy Vault -> Central Plaza
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Central Plaza");
    // 11. Bandit moves Central Plaza -> Gatehouse
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Gatehouse");
    // 12. Bandit unlocks Main Gate using Master Keycard
    await step("Bandit", a => a.verb === "UNLOCK" && a.targetZoneName === "Main Gate");
    // 13. Inky moves Gatehouse -> Main Gate
    await step("Inky", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Gate");
    // 14. Inky escapes
    await step("Inky", a => a.verb === "ESCAPE");
    // 15. Milo moves Gatehouse -> Main Gate
    await step("Milo", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Gate");
    // 16. Milo escapes
    await step("Milo", a => a.verb === "ESCAPE");
    // 17. Bandit moves Gatehouse -> Main Gate
    await step("Bandit", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Gate");
    // 18. Bandit escapes
    await step("Bandit", a => a.verb === "ESCAPE");
    // 19. Ellie moves Central Plaza -> Gatehouse
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Gatehouse");
    // 20. Ellie moves Gatehouse -> Main Gate
    await step("Ellie", a => a.verb === "TRAVERSE" && a.targetZoneName === "Main Gate");
    // 21. Ellie escapes
    await step("Ellie", a => a.verb === "ESCAPE");

    await assertAllEscaped(4);
  });
});
