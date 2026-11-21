import { describe, it, expect } from "bun:test";
import { ActionResolver } from "../../src/core/action-resolver.js";

describe("ActionResolver Pure Domain Tests", () => {
  it("resolves ESCAPE when animal is in an exit zone with unlocked paths", () => {
    const animal = { id: 1, label: "Animal", props: { name: "Milo", escaped: false } };
    const exitZone = { id: 10, label: "Zone", props: { name: "Service Exit", isExit: true } };

    const snapshot = {
      nodes: [animal, exitZone],
      edges: [{ id: 100, source: 1, target: 10, type: "IN_ZONE" }]
    };

    const res = ActionResolver.resolve(animal, snapshot);
    expect(res.isEscaped).toBe(false);
    expect(res.isBlocked).toBe(false);
    expect(res.actions).toHaveLength(1);
    expect(res.actions[0].verb).toBe("ESCAPE");
  });

  it("blocks animal actions when animal has unmet cravings (WANTS)", () => {
    const inky = { id: 2, label: "Animal", props: { name: "Inky", escaped: false } };
    const zone = { id: 10, label: "Zone", props: { name: "Touch Tank" } };
    const fish = { id: 20, label: "Item", props: { name: "Fresh Fish" } };

    const snapshot = {
      nodes: [inky, zone, fish],
      edges: [
        { id: 101, source: 2, target: 10, type: "IN_ZONE" },
        { id: 102, source: 2, target: 20, type: "WANTS" }
      ]
    };

    const res = ActionResolver.resolve(inky, snapshot);
    expect(res.isBlocked).toBe(true);
    expect(res.actions).toHaveLength(0);
    expect(res.wantedItems).toHaveLength(1);
    expect(res.wantedItems[0].props.name).toBe("Fresh Fish");
  });

  it("checks trait compatibility for specialized passages (e.g. climber vents)", () => {
    const miloClimber = { id: 1, label: "Animal", props: { name: "Milo", trait: "climber", escaped: false } };
    const inkySwimmer = { id: 2, label: "Animal", props: { name: "Inky", trait: "aquatic", escaped: false } };
    const startZone = { id: 10, label: "Zone", props: { name: "Pen" } };
    const ventDest = { id: 20, label: "Zone", props: { name: "Canopy" } };

    const ventEdge = {
      id: 200,
      source: 10,
      target: 20,
      type: "CONNECTS_TO",
      props: { icon: "🪜", trait: "climber", locked: false }
    };

    const snapshot = {
      nodes: [miloClimber, inkySwimmer, startZone, ventDest],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 2, target: 10, type: "IN_ZONE" },
        ventEdge
      ]
    };

    // Milo (climber) CAN traverse vent
    const miloActions = ActionResolver.resolve(miloClimber, snapshot).actions;
    expect(miloActions.some((a) => a.verb === "TRAVERSE" && a.targetZoneId === 20)).toBe(true);

    // Inky (aquatic) CANNOT traverse climber vent
    const inkyActions = ActionResolver.resolve(inkySwimmer, snapshot).actions;
    expect(inkyActions.some((a) => a.verb === "TRAVERSE" && a.targetZoneId === 20)).toBe(false);
  });

  it("resolves UNLOCK directly when carrying matching keycard for locked connected corridor", () => {
    const keycard = { id: 50, label: "Item", props: { name: "Keycard", unlocks: "security_gate" } };
    const animal = { id: 1, label: "Animal", props: { name: "Milo", escaped: false } };
    const startZone = { id: 10, label: "Zone", props: { name: "Pen" } };
    const exitZone = { id: 20, label: "Zone", props: { name: "Exit", isExit: true } };

    const lockedGate = {
      id: 300,
      source: 10,
      target: 20,
      type: "CONNECTS_TO",
      props: { locked: true, lockType: "security_gate" }
    };

    const snapshot = {
      nodes: [animal, keycard, startZone, exitZone],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 1, target: 50, type: "CARRIES" },
        lockedGate
      ]
    };

    // Carrying matching keycard -> Direct UNLOCK action available, no filler approach
    const res = ActionResolver.resolve(animal, snapshot);
    expect(res.actions.some((a) => a.verb === "UNLOCK" && a.connId === 300)).toBe(true);
    expect(res.actions.some((a) => a.verb === "APPROACH_LOCK")).toBe(false);
  });

  it("resolves TRADE action when carrying item wanted by partner animal in same room", () => {
    const milo = { id: 1, label: "Animal", props: { name: "Milo", emoji: "🐒" } };
    const brutus = { id: 2, label: "Animal", props: { name: "Brutus", emoji: "🐘" } };
    const banana = { id: 10, label: "Item", props: { name: "Banana", emoji: "🍌" } };
    const peanuts = { id: 20, label: "Item", props: { name: "Peanuts", emoji: "🥜" } };
    const plaza = { id: 100, label: "Zone", props: { name: "Plaza" } };

    const snapshot = {
      nodes: [milo, brutus, banana, peanuts, plaza],
      edges: [
        { id: 1, source: 1, target: 100, type: "IN_ZONE" },
        { id: 2, source: 2, target: 100, type: "IN_ZONE" },
        { id: 3, source: 1, target: 10, type: "CARRIES" },  // Milo carries Banana
        { id: 4, source: 2, target: 10, type: "WANTS" },    // Brutus wants Banana
        { id: 5, source: 2, target: 20, type: "CARRIES" }   // Brutus carries Peanuts to give
      ]
    };

    const res = ActionResolver.resolve(milo, snapshot);
    const tradeAction = res.actions.find((a) => a.verb === "TRADE");
    expect(tradeAction).toBeDefined();
    expect(tradeAction.partnerId).toBe(2);
    expect(tradeAction.wantedItemId).toBe(10);
    expect(tradeAction.rewardItemId).toBe(20);
    expect(tradeAction.cypher).toContain("DELETE c1,c2,w");
  });

  it("inspects barrier and identifies keyholder and location", () => {
    const milo = { id: 1, label: "Animal", props: { name: "Milo" } };
    const keycard = { id: 2, label: "Item", props: { name: "Keycard", unlocks: "security_gate" } };
    const z1 = { id: 10, label: "Zone", props: { name: "Plaza" } };
    const z2 = { id: 20, label: "Zone", props: { name: "Exit" } };
    const lockedGate = {
      id: 300,
      source: 10,
      target: 20,
      type: "CONNECTS_TO",
      props: { locked: true, lockType: "security_gate" }
    };

    const snapshot = {
      nodes: [milo, keycard, z1, z2],
      edges: [
        { id: 100, source: 1, target: 10, type: "IN_ZONE" },
        { id: 101, source: 1, target: 2, type: "CARRIES" },
        lockedGate
      ]
    };

    const info = ActionResolver.inspectBarrier(
      { edge: lockedGate, lockType: "security_gate", locked: true, sourceZone: z1, targetZone: z2 },
      snapshot
    );

    expect(info.isLocked).toBe(true);
    expect(info.lockType).toBe("security_gate");
    expect(info.keyItem.props.name).toBe("Keycard");
    expect(info.carrierNode.props.name).toBe("Milo");
    expect(info.keyZoneNode).toBeNull();
  });

  it("pathfinds multi-room ESCAPE when all intermediate gates to Service Exit are unlocked", () => {
    const milo = { id: 1, label: "Animal", props: { name: "Milo", escaped: false, trait: "climber" } };
    const cage = { id: 10, label: "Zone", props: { name: "Primate Enclosure", isExit: false } };
    const plaza = { id: 20, label: "Zone", props: { name: "Main Plaza", isExit: false } };
    const exit = { id: 30, label: "Zone", props: { name: "Service Exit", isExit: true } };

    const snapshot = {
      nodes: [milo, cage, plaza, exit],
      edges: [
        { id: 1, source: 1, target: 10, type: "IN_ZONE" },
        // Unlocked cage -> plaza
        { id: 2, source: 10, target: 20, type: "CONNECTS_TO", props: { locked: false } },
        // Unlocked plaza -> exit
        { id: 3, source: 20, target: 30, type: "CONNECTS_TO", props: { locked: false } }
      ]
    };

    const res = ActionResolver.resolve(milo, snapshot);
    const escapeAction = res.actions.find((a) => a.verb === "ESCAPE");
    expect(escapeAction).toBeDefined();
    expect(escapeAction.label).toContain("Escape to Freedom!");
    expect(escapeAction.label).toContain("Service Exit");
    expect(escapeAction.cypher).toContain("id(dest)=30");
    expect(escapeAction.cypher).toContain("a.escaped=true");
  });

  it("resolves UNLOCK for Bandit (lockpick) on safe_dial container without requiring a key", () => {
    const bandit = { id: 1, label: "Animal", props: { name: "Bandit", trait: "lockpick", escaped: false } };
    const safe = { id: 2, label: "Container", props: { name: "Wall Safe", locked: true, lockType: "safe_dial" } };
    const keycard = { id: 3, label: "Item", props: { name: "Keycard", unlocks: "security_gate" } };
    const office = { id: 10, label: "Zone", props: { name: "Security Office" } };

    const snapshot = {
      nodes: [bandit, safe, keycard, office],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 2, target: 10, type: "IN_ZONE" },
        { id: 103, source: 2, target: 3, type: "CARRIES" } // Safe carries keycard
      ]
    };

    const res = ActionResolver.resolve(bandit, snapshot);
    const unlockSafe = res.actions.find((a) => a.verb === "UNLOCK" && a.containerId === 2);
    expect(unlockSafe).toBeDefined();
    expect(unlockSafe.label).toContain("Crack Wall Safe");
    expect(unlockSafe.cypher).toContain("MATCH (c:Container)-[r:CARRIES]->(i:Item),(z:Zone)");
    expect(unlockSafe.cypher).toContain("WHERE id(c)=2 AND id(z)=10");
  });

  it("requires key for animal without lockpick trait to unlock container", () => {
    const milo = { id: 1, label: "Animal", props: { name: "Milo", trait: "climber", escaped: false } };
    const safe = { id: 2, label: "Container", props: { name: "Wall Safe", locked: true, lockType: "safe_dial" } };
    const office = { id: 10, label: "Zone", props: { name: "Security Office" } };

    const snapshotNoKey = {
      nodes: [milo, safe, office],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 2, target: 10, type: "IN_ZONE" }
      ]
    };

    const resNoKey = ActionResolver.resolve(milo, snapshotNoKey);
    expect(resNoKey.actions.some((a) => a.verb === "UNLOCK" && a.containerId === 2)).toBe(false);

    // Now give Milo safe_dial key (safe combo)
    const combo = { id: 5, label: "Item", props: { name: "Safe Combo", unlocks: "safe_dial" } };
    const snapshotWithKey = {
      nodes: [milo, safe, office, combo],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 2, target: 10, type: "IN_ZONE" },
        { id: 103, source: 1, target: 5, type: "CARRIES" }
      ]
    };

    const resWithKey = ActionResolver.resolve(milo, snapshotWithKey);
    const unlockAction = resWithKey.actions.find((a) => a.verb === "UNLOCK" && a.containerId === 2);
    expect(unlockAction).toBeDefined();
    expect(unlockAction.label).toContain("Open Wall Safe");
  });

  it("resolves UNLOCK for Ellie (heavy) on pipe_valve door without requiring wrench", () => {
    const ellie = { id: 1, label: "Animal", props: { name: "Ellie", trait: "heavy", escaped: false } };
    const pumpRoom = { id: 10, label: "Zone", props: { name: "Pump Room" } };
    const plaza = { id: 20, label: "Zone", props: { name: "Main Plaza" } };
    const valveEdge = {
      id: 300,
      source: 10,
      target: 20,
      type: "CONNECTS_TO",
      props: { locked: true, lockType: "pipe_valve", icon: "🚰" }
    };

    const snapshot = {
      nodes: [ellie, pumpRoom, plaza],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        valveEdge
      ]
    };

    const res = ActionResolver.resolve(ellie, snapshot);
    const unlockAction = res.actions.find((a) => a.verb === "UNLOCK" && a.connId === 300);
    expect(unlockAction).toBeDefined();
    expect(unlockAction.label).toContain("Force");
    expect(unlockAction.label).toContain("Pipe Valve");
  });

  it("resolves UNLOCK with Token on Vending Machine container", () => {
    const milo = { id: 1, label: "Animal", props: { name: "Milo", trait: "climber", escaped: false } };
    const token = { id: 5, label: "Item", props: { name: "Token", unlocks: "coin_slot" } };
    const vending = { id: 6, label: "Container", props: { name: "Vending Machine", locked: true, lockType: "coin_slot" } };
    const foodCourt = { id: 10, label: "Zone", props: { name: "Food Court" } };

    const snapshot = {
      nodes: [milo, token, vending, foodCourt],
      edges: [
        { id: 101, source: 1, target: 10, type: "IN_ZONE" },
        { id: 102, source: 6, target: 10, type: "IN_ZONE" },
        { id: 103, source: 1, target: 5, type: "CARRIES" }
      ]
    };

    const res = ActionResolver.resolve(milo, snapshot);
    const insertToken = res.actions.find((a) => a.verb === "UNLOCK" && a.containerId === 6);
    expect(insertToken).toBeDefined();
    expect(insertToken.label).toContain("Insert Token");
    expect(insertToken.label).toContain("Vending Machine");
  });

  it("allows Ellie (heavy) to force pipe valve on aquatic route, but prevents Ellie from traversing it", () => {
    const ellie = { id: 102, label: "Animal", props: { name: "Ellie", trait: "heavy", escaped: false } };
    const inky = { id: 101, label: "Animal", props: { name: "Inky", trait: "aquatic", escaped: false } };
    const plaza = { id: 302, label: "Zone", props: { name: "Maintenance Plaza" } };
    const reservoir = { id: 303, label: "Zone", props: { name: "Water Reservoir" } };

    // Locked valve with aquatic trait
    const lockedAquaticValve = {
      id: 406,
      source: 302,
      target: 303,
      type: "CONNECTS_TO",
      props: { locked: true, lockType: "pipe_valve", trait: "aquatic", icon: "🔧" }
    };

    const snapshotLocked = {
      nodes: [ellie, inky, plaza, reservoir],
      edges: [
        { id: 101, source: 102, target: 302, type: "IN_ZONE" },
        lockedAquaticValve
      ]
    };

    // Ellie can UNLOCK (force) the valve using her heavy trait
    const ellieRes1 = ActionResolver.resolve(ellie, snapshotLocked);
    const forceAction = ellieRes1.actions.find((a) => a.verb === "UNLOCK" && a.connId === 406);
    expect(forceAction).toBeDefined();

    // Now valve is unlocked:
    const unlockedAquaticValve = {
      ...lockedAquaticValve,
      props: { ...lockedAquaticValve.props, locked: false }
    };

    const snapshotUnlockedEllie = {
      nodes: [ellie, plaza, reservoir],
      edges: [
        { id: 101, source: 102, target: 302, type: "IN_ZONE" },
        unlockedAquaticValve
      ]
    };

    // Ellie still cannot TRAVERSE because trait is aquatic and she has heavy trait
    const ellieRes2 = ActionResolver.resolve(ellie, snapshotUnlockedEllie);
    const ellieTraverse = ellieRes2.actions.find((a) => a.verb === "TRAVERSE" && a.destId === 303);
    expect(ellieTraverse).toBeUndefined();

    // But Inky (aquatic) can TRAVERSE once unlocked
    const snapshotUnlockedInky = {
      nodes: [inky, plaza, reservoir],
      edges: [
        { id: 102, source: 101, target: 302, type: "IN_ZONE" },
        unlockedAquaticValve
      ]
    };
    const inkyRes = ActionResolver.resolve(inky, snapshotUnlockedInky);
    const inkyTraverse = inkyRes.actions.find((a) => a.verb === "TRAVERSE" && a.targetZoneId === 303);
    expect(inkyTraverse).toBeDefined();
  });

  describe("Squad Getaway Breakout Pure Logic", () => {
    it("evaluates canAllEscape=true when all squad members have clear paths to Service Exit", () => {
      const milo = { id: 1, label: "Animal", props: { name: "Milo", escaped: false } };
      const inky = { id: 2, label: "Animal", props: { name: "Inky", escaped: false } };
      const plaza = { id: 10, label: "Zone", props: { name: "Main Plaza", isExit: false } };
      const tank = { id: 20, label: "Zone", props: { name: "Touch Tank", isExit: false } };
      const exit = { id: 30, label: "Zone", props: { name: "Service Exit", isExit: true } };

      const snapshot = {
        nodes: [milo, inky, plaza, tank, exit],
        edges: [
          { id: 1, source: 1, target: 10, type: "IN_ZONE" },
          { id: 2, source: 2, target: 20, type: "IN_ZONE" },
          // Unlocked routes to exit
          { id: 3, source: 10, target: 30, type: "CONNECTS_TO", props: { locked: false } },
          { id: 4, source: 20, target: 30, type: "CONNECTS_TO", props: { locked: false } }
        ]
      };

      const squadResult = ActionResolver.evaluateSquadEscape(snapshot);
      expect(squadResult.canAllEscape).toBe(true);
      expect(squadResult.escapeRoutes[1]).toBeDefined();
      expect(squadResult.escapeRoutes[2]).toBeDefined();

      // ActionResolver.resolve prepends SIGNAL_GETAWAY at actions[0] while retaining individual actions
      const miloRes = ActionResolver.resolve(milo, snapshot);
      expect(miloRes.actions[0].verb).toBe("SIGNAL_GETAWAY");
      expect(miloRes.actions[0].cssClass).toContain("hero-action");
      expect(miloRes.actions[0].label).toContain("SIGNAL THE GETAWAY");
      expect(miloRes.actions[0].cypher).toContain("id(a)=1 AND id(dest)=30");
      expect(miloRes.actions[0].cypher).toContain("id(a)=2 AND id(dest)=30");

      // Milo still has individual actions available underneath
      expect(miloRes.actions.some((a) => a.verb === "ESCAPE")).toBe(true);
      expect(miloRes.actions.some((a) => a.verb === "TRAVERSE")).toBe(true);
    });

    it("evaluates canAllEscape=false if any squad member still has an unsatisfied craving (WANTS)", () => {
      const milo = { id: 1, label: "Animal", props: { name: "Milo", escaped: false } };
      const ellie = { id: 2, label: "Animal", props: { name: "Ellie", escaped: false } };
      const peanuts = { id: 3, label: "Item", props: { name: "Peanuts" } };
      const plaza = { id: 10, label: "Zone", props: { name: "Main Plaza", isExit: false } };
      const exit = { id: 30, label: "Zone", props: { name: "Service Exit", isExit: true } };

      const snapshot = {
        nodes: [milo, ellie, peanuts, plaza, exit],
        edges: [
          { id: 1, source: 1, target: 10, type: "IN_ZONE" },
          { id: 2, source: 2, target: 10, type: "IN_ZONE" },
          { id: 3, source: 2, target: 3, type: "WANTS" }, // Ellie wants Peanuts!
          { id: 4, source: 10, target: 30, type: "CONNECTS_TO", props: { locked: false } }
        ]
      };

      const squadResult = ActionResolver.evaluateSquadEscape(snapshot);
      expect(squadResult.canAllEscape).toBe(false);

      const miloRes = ActionResolver.resolve(milo, snapshot);
      // Hero getaway action should NOT appear
      expect(miloRes.actions.some((a) => a.verb === "SIGNAL_GETAWAY")).toBe(false);
      // But Milo's individual escape action IS still available
      expect(miloRes.actions.some((a) => a.verb === "ESCAPE")).toBe(true);
    });

    it("evaluates canAllEscape=false if any squad member is blocked by a locked gate", () => {
      const milo = { id: 1, label: "Animal", props: { name: "Milo", escaped: false } };
      const inky = { id: 2, label: "Animal", props: { name: "Inky", escaped: false } };
      const plaza = { id: 10, label: "Zone", props: { name: "Main Plaza", isExit: false } };
      const lockedCell = { id: 20, label: "Zone", props: { name: "Locked Cell", isExit: false } };
      const exit = { id: 30, label: "Zone", props: { name: "Service Exit", isExit: true } };

      const snapshot = {
        nodes: [milo, inky, plaza, lockedCell, exit],
        edges: [
          { id: 1, source: 1, target: 10, type: "IN_ZONE" },
          { id: 2, source: 2, target: 20, type: "IN_ZONE" }, // Inky is locked in
          { id: 3, source: 10, target: 30, type: "CONNECTS_TO", props: { locked: false } },
          { id: 4, source: 20, target: 10, type: "CONNECTS_TO", props: { locked: true } } // Gate to plaza is locked
        ]
      };

      const squadResult = ActionResolver.evaluateSquadEscape(snapshot);
      expect(squadResult.canAllEscape).toBe(false);

      const miloRes = ActionResolver.resolve(milo, snapshot);
      expect(miloRes.actions.some((a) => a.verb === "SIGNAL_GETAWAY")).toBe(false);
    });
  });
});
