import { describe, it, expect, beforeAll } from "bun:test";
import { RelateWasmClient } from "../../src/db/relate-wasm-client.js";
import { ActionResolver } from "../../src/core/action-resolver.js";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";
import level04 from "../../levels/level-04.json";
import level05 from "../../levels/level-05.json";

describe("BDD Campaign Level Solvability & State Invariants", () => {
  let client;

  beforeAll(async () => {
    client = new RelateWasmClient();
    await client.init();
  });

  it("Campaign Levels 1 through 5 seeds load and pass invariant checks", async () => {
    const levels = [level01, level02, level03, level04, level05];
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
    let snapshot = await client.fetchFullGraph();
    const findAnimal = (name) => snapshot.nodes.find((n) => n.props?.name === name);

    expect(findAnimal("Milo")).toBeDefined();
    expect(findAnimal("Inky")).toBeDefined();

    // Turn 1: Inky swims Touch Tank -> Main Plaza
    let inky = findAnimal("Inky");
    let inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const swimToPlaza = inkyActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    expect(swimToPlaza).toBeDefined();
    await client.query(swimToPlaza.cypher);

    // Turn 2: Inky steals Keycard from Bob
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const stealKey = inkyActions.find((a) => a.verb === "TAKE" && a.itemName === "Keycard");
    expect(stealKey).toBeDefined();
    await client.query(stealKey.cypher);

    // Turn 3: Inky approaches lock to unlock cage
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const approachCageLock = inkyActions.find((a) => a.verb === "APPROACH_LOCK");
    expect(approachCageLock).toBeDefined();
    await client.query(approachCageLock.cypher);

    // Turn 4: Inky unlocks north_gate
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const unlockCage = inkyActions.find((a) => a.verb === "UNLOCK");
    expect(unlockCage).toBeDefined();
    await client.query(unlockCage.cypher);

    // Turn 5: Milo moves Primate Enclosure -> Main Plaza
    snapshot = await client.fetchFullGraph();
    let milo = findAnimal("Milo");
    let miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const miloToPlaza = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    expect(miloToPlaza).toBeDefined();
    await client.query(miloToPlaza.cypher);

    // Turn 6: Inky approaches exit_gate
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const approachExit = inkyActions.find((a) => a.verb === "APPROACH_LOCK");
    expect(approachExit).toBeDefined();
    await client.query(approachExit.cypher);

    // Turn 7: Inky unlocks exit_gate
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const unlockExit = inkyActions.find((a) => a.verb === "UNLOCK");
    expect(unlockExit).toBeDefined();
    await client.query(unlockExit.cypher);

    // Turn 8 & 9: Inky and Milo traverse to Service Exit and escape
    for (const name of ["Inky", "Milo"]) {
      snapshot = await client.fetchFullGraph();
      let animal = findAnimal(name);
      let actions = ActionResolver.resolve(animal, snapshot).actions;

      const moveToExit = actions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
      expect(moveToExit).toBeDefined();
      await client.query(moveToExit.cypher);

      snapshot = await client.fetchFullGraph();
      animal = findAnimal(name);
      actions = ActionResolver.resolve(animal, snapshot).actions;

      const escapeAct = actions.find((a) => a.verb === "ESCAPE");
      expect(escapeAct).toBeDefined();
      await client.query(escapeAct.cypher);
    }

    // Verify all animals escaped
    snapshot = await client.fetchFullGraph();
    const finalAnimals = snapshot.nodes.filter((n) =>
      Array.isArray(n.labels) ? n.labels.includes("Animal") : n.labels === "Animal"
    );
    expect(finalAnimals.length).toBe(2);
    expect(finalAnimals.every((a) => a.props?.escaped === true)).toBe(true);
  });

  it("Level 4: Four-Way Barter Heist executes end-to-end to full squad freedom", async () => {
    // 1. Seed level 4 graph into in-memory Relate
    await client.executeBatch(level04.cypherSeed);

    let snapshot = await client.fetchFullGraph();
    const findAnimal = (name) => snapshot.nodes.find((n) => n.props?.name === name);

    // Initial check: 4 animals loaded
    expect(findAnimal("Milo")).toBeDefined();
    expect(findAnimal("Inky")).toBeDefined();
    expect(findAnimal("Brutus")).toBeDefined();
    expect(findAnimal("Zazu")).toBeDefined();

    // Inky, Brutus, Zazu start blocked by desires
    expect(ActionResolver.resolve(findAnimal("Inky"), snapshot).isBlocked).toBe(true);
    expect(ActionResolver.resolve(findAnimal("Brutus"), snapshot).isBlocked).toBe(true);
    expect(ActionResolver.resolve(findAnimal("Zazu"), snapshot).isBlocked).toBe(true);

    // Turn 1: Milo takes Banana in Jungle Canopy
    let milo = findAnimal("Milo");
    let miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const takeBanana = miloActions.find((a) => a.verb === "TAKE" && a.itemName === "Banana");
    expect(takeBanana).toBeDefined();
    await client.query(takeBanana.cypher);

    // Turn 2: Milo moves to Main Plaza
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const toPlaza = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    expect(toPlaza).toBeDefined();
    await client.query(toPlaza.cypher);

    // Turn 3: Milo trades Banana to Brutus for Peanuts
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const tradeBrutus = miloActions.find((a) => a.verb === "TRADE" && a.partnerName === "Brutus");
    expect(tradeBrutus).toBeDefined();
    await client.query(tradeBrutus.cypher);

    // Brutus should now be unblocked!
    snapshot = await client.fetchFullGraph();
    expect(ActionResolver.resolve(findAnimal("Brutus"), snapshot).isBlocked).toBe(false);

    // Turn 4: Milo moves to Desert Oasis
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const toOasis = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Desert Oasis");
    expect(toOasis).toBeDefined();
    await client.query(toOasis.cypher);

    // Turn 5: Milo trades Peanuts to Zazu for Fresh Fish
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const tradeZazu = miloActions.find((a) => a.verb === "TRADE" && a.partnerName === "Zazu");
    expect(tradeZazu).toBeDefined();
    await client.query(tradeZazu.cypher);

    // Zazu should now be unblocked!
    snapshot = await client.fetchFullGraph();
    expect(ActionResolver.resolve(findAnimal("Zazu"), snapshot).isBlocked).toBe(false);

    // Turn 6: Milo moves back to Main Plaza
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const backToPlaza = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    expect(backToPlaza).toBeDefined();
    await client.query(backToPlaza.cypher);

    // Turn 7: Milo gives Fresh Fish to Inky
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const tradeInky = miloActions.find((a) => a.verb === "TRADE" && a.partnerName === "Inky");
    expect(tradeInky).toBeDefined();
    await client.query(tradeInky.cypher);

    // Inky should now be unblocked!
    snapshot = await client.fetchFullGraph();
    expect(ActionResolver.resolve(findAnimal("Inky"), snapshot).isBlocked).toBe(false);

    // Turn 8: Inky moves to Arctic Ice
    let inky = findAnimal("Inky");
    let inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyToArctic = inkyActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Arctic Ice");
    expect(inkyToArctic).toBeDefined();
    await client.query(inkyToArctic.cypher);

    // Turn 9: Inky takes Keycard in Arctic Ice
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyTakeKey = inkyActions.find((a) => a.verb === "TAKE" && a.itemName === "Keycard");
    expect(inkyTakeKey).toBeDefined();
    await client.query(inkyTakeKey.cypher);

    // Turn 10: Inky moves back to Main Plaza
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyToPlaza = inkyActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
    expect(inkyToPlaza).toBeDefined();
    await client.query(inkyToPlaza.cypher);

    // Turn 11: Inky approaches and unlocks Service Exit
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const approachExit = inkyActions.find((a) => a.verb === "APPROACH_LOCK");
    expect(approachExit).toBeDefined();
    await client.query(approachExit.cypher);

    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const unlockExit = inkyActions.find((a) => a.verb === "UNLOCK");
    expect(unlockExit).toBeDefined();
    await client.query(unlockExit.cypher);

    // All animals can now move to Service Exit and escape!
    const animalNames = ["Milo", "Inky", "Zazu", "Brutus"];
    for (const name of animalNames) {
      snapshot = await client.fetchFullGraph();
      let animal = findAnimal(name);

      // If in Desert Oasis (Zazu), move to Main Plaza first
      let actions = ActionResolver.resolve(animal, snapshot).actions;
      const moveToPlaza = actions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Main Plaza");
      if (moveToPlaza) {
        await client.query(moveToPlaza.cypher);
        snapshot = await client.fetchFullGraph();
        animal = findAnimal(name);
        actions = ActionResolver.resolve(animal, snapshot).actions;
      }

      // Move to Service Exit
      const moveToExit = actions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
      expect(moveToExit).toBeDefined();
      await client.query(moveToExit.cypher);

      // Escape!
      snapshot = await client.fetchFullGraph();
      animal = findAnimal(name);
      actions = ActionResolver.resolve(animal, snapshot).actions;
      const escapeAct = actions.find((a) => a.verb === "ESCAPE");
      expect(escapeAct).toBeDefined();
      await client.query(escapeAct.cypher);
    }

    // FINAL ASSERTION: Every single animal has escaped === true in Relate!
    snapshot = await client.fetchFullGraph();
    const finalAnimals = snapshot.nodes.filter((n) =>
      Array.isArray(n.labels) ? n.labels.includes("Animal") : n.labels === "Animal"
    );
    expect(finalAnimals.length).toBe(4);
    expect(finalAnimals.every((a) => a.props?.escaped === true)).toBe(true);
  });

  it("Level 5: Dual Valve Syndicate executes end-to-end to full squad freedom", async () => {
    // 1. Seed level 5 graph into in-memory Relate
    await client.executeBatch(level05.cypherSeed);

    let snapshot = await client.fetchFullGraph();
    const findAnimal = (name) => snapshot.nodes.find((n) => n.props?.name === name);

    // Initial check: 3 animals (Milo, Inky, Ellie)
    expect(findAnimal("Milo")).toBeDefined();
    expect(findAnimal("Inky")).toBeDefined();
    expect(findAnimal("Ellie")).toBeDefined();

    // Turn 1: Milo picks up Peanuts in Jungle Canopy
    let milo = findAnimal("Milo");
    let miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const takePeanuts = miloActions.find((a) => a.verb === "TAKE" && a.itemName === "Peanuts");
    expect(takePeanuts).toBeDefined();
    await client.query(takePeanuts.cypher);

    // Turn 2: Milo moves Jungle Canopy -> Maintenance Plaza
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const toPlaza = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Maintenance Plaza");
    expect(toPlaza).toBeDefined();
    await client.query(toPlaza.cypher);

    // Turn 3: Milo moves Maintenance Plaza -> Security Office
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const toOffice = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Security Office");
    expect(toOffice).toBeDefined();
    await client.query(toOffice.cypher);

    // Turn 4: Milo steals Fish from Guard Robbie in Security Office
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const stealFish = miloActions.find((a) => a.verb === "TAKE" && a.itemName === "Fish");
    expect(stealFish).toBeDefined();
    await client.query(stealFish.cypher);

    // Turn 5: Milo moves Security Office -> Maintenance Plaza
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const backToPlaza = miloActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Maintenance Plaza");
    expect(backToPlaza).toBeDefined();
    await client.query(backToPlaza.cypher);

    // Turn 6: Milo gives Fish to Inky
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const tradeInky = miloActions.find((a) => a.verb === "TRADE" && a.partnerName === "Inky");
    expect(tradeInky).toBeDefined();
    await client.query(tradeInky.cypher);

    // Turn 7: Milo trades Peanuts to Ellie for Wrench
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const tradeEllie = miloActions.find((a) => a.verb === "TRADE" && a.partnerName === "Ellie");
    expect(tradeEllie).toBeDefined();
    await client.query(tradeEllie.cypher);

    // Turn 8: Milo approaches and unlocks Water Reservoir using Wrench
    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const approachValve = miloActions.find(
      (a) => a.verb === "APPROACH_LOCK" && a.label.includes("Water Reservoir")
    );
    expect(approachValve).toBeDefined();
    await client.query(approachValve.cypher);

    snapshot = await client.fetchFullGraph();
    milo = findAnimal("Milo");
    miloActions = ActionResolver.resolve(milo, snapshot).actions;
    const unlockValve = miloActions.find((a) => a.verb === "UNLOCK");
    expect(unlockValve).toBeDefined();
    await client.query(unlockValve.cypher);

    // Turn 9: Inky moves Maintenance Plaza -> Water Reservoir
    snapshot = await client.fetchFullGraph();
    let inky = findAnimal("Inky");
    let inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyToReservoir = inkyActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Water Reservoir");
    expect(inkyToReservoir).toBeDefined();
    await client.query(inkyToReservoir.cypher);

    // Turn 10: Inky picks up Keycard in Water Reservoir
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyTakeKey = inkyActions.find((a) => a.verb === "TAKE" && a.itemName === "Keycard");
    expect(inkyTakeKey).toBeDefined();
    await client.query(inkyTakeKey.cypher);

    // Turn 11: Inky moves Water Reservoir -> Maintenance Plaza
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const inkyBackToPlaza = inkyActions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Maintenance Plaza");
    expect(inkyBackToPlaza).toBeDefined();
    await client.query(inkyBackToPlaza.cypher);

    // Turn 12: Inky approaches and unlocks Service Exit using Keycard
    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const approachExit = inkyActions.find((a) => a.verb === "APPROACH_LOCK");
    expect(approachExit).toBeDefined();
    await client.query(approachExit.cypher);

    snapshot = await client.fetchFullGraph();
    inky = findAnimal("Inky");
    inkyActions = ActionResolver.resolve(inky, snapshot).actions;
    const unlockExit = inkyActions.find((a) => a.verb === "UNLOCK");
    expect(unlockExit).toBeDefined();
    await client.query(unlockExit.cypher);

    // Turns 13-18: Milo, Inky, Ellie move to Service Exit and escape!
    for (const name of ["Milo", "Inky", "Ellie"]) {
      snapshot = await client.fetchFullGraph();
      let animal = findAnimal(name);
      let actions = ActionResolver.resolve(animal, snapshot).actions;

      const moveToExit = actions.find((a) => a.verb === "TRAVERSE" && a.targetZoneName === "Service Exit");
      expect(moveToExit).toBeDefined();
      await client.query(moveToExit.cypher);

      snapshot = await client.fetchFullGraph();
      animal = findAnimal(name);
      actions = ActionResolver.resolve(animal, snapshot).actions;

      const escapeAct = actions.find((a) => a.verb === "ESCAPE");
      expect(escapeAct).toBeDefined();
      await client.query(escapeAct.cypher);
    }

    // FINAL ASSERTION: All 3 animals have escaped === true in Relate!
    snapshot = await client.fetchFullGraph();
    const finalAnimals = snapshot.nodes.filter((n) =>
      Array.isArray(n.labels) ? n.labels.includes("Animal") : n.labels === "Animal"
    );
    expect(finalAnimals.length).toBe(3);
    expect(finalAnimals.every((a) => a.props?.escaped === true)).toBe(true);
  });
});
