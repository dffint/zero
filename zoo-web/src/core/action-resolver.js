// src/core/action-resolver.js
import { CypherActions } from "../cypher/actions.js";

/**
 * Pure domain logic to resolve available actions, dialogue status,
 * inventory, and locks for any selected entity based on the graph state.
 */
export class ActionResolver {
  /**
   * Resolves the full contextual status and available action list for an animal.
   *
   * @param {Object} selectedNode - The node being inspected
   * @param {Object} graphSnapshot - { nodes: Array, edges: Array }
   * @returns {Object} {
   *   animalId,
   *   currentZone,
   *   carriedItems,
   *   wantedItems,
   *   isBlocked,
   *   isEscaped,
   *   actions: Array<ActionDescriptor>,
   *   dropActions: Array<ActionDescriptor>
   * }
   */
  static resolve(selectedNode, { nodes = [], edges = [] } = {}) {
    if (!selectedNode) {
      return { actions: [], dropActions: [], carriedItems: [], wantedItems: [], currentZone: null, isBlocked: false, isEscaped: false };
    }

    const animalId = selectedNode.id;
    const props = selectedNode.props || {};
    const label = Array.isArray(selectedNode.labels) ? selectedNode.labels[0] : (selectedNode.label || selectedNode.labels);
    const trait = props.trait || null;
    const isEscaped = Boolean(props.escaped);

    if (label !== "Animal") {
      return { actions: [], dropActions: [], carriedItems: [], wantedItems: [], currentZone: null, isBlocked: false, isEscaped: false };
    }

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const inZoneEdge = edges.find((e) => e.source === animalId && e.type === "IN_ZONE");
    const currentZone = inZoneEdge ? nodeById.get(inZoneEdge.target) : null;

    const carriedItems = edges
      .filter((e) => e.source === animalId && e.type === "CARRIES")
      .map((e) => nodeById.get(e.target))
      .filter(Boolean);

    const wantedItems = edges
      .filter((e) => e.source === animalId && e.type === "WANTS")
      .map((e) => nodeById.get(e.target))
      .filter(Boolean);

    const dropActions = carriedItems.map((item) => ({
      verb: "DROP",
      itemId: item.id,
      itemName: item.props?.name,
      itemEmoji: item.props?.emoji || "",
      label: `Drop ${item.props?.name}`,
      cypher: currentZone
        ? CypherActions.drop({ animalId, itemId: item.id, zoneId: currentZone.id })
        : null
    }));

    if (isEscaped) {
      return { animalId, currentZone, carriedItems, wantedItems, isBlocked: false, isEscaped: true, actions: [], dropActions };
    }

    // If an animal has unmet cravings (WANTS), they refuse to move/act
    const isBlocked = wantedItems.length > 0;
    if (isBlocked || !currentZone) {
      return { animalId, currentZone, carriedItems, wantedItems, isBlocked, isEscaped: false, actions: [], dropActions };
    }

    const actions = [];

    // 1. ESCAPE Action (direct if in exit zone, or pathfinding if an unobstructed route exists)
    const exitRoute = ActionResolver.findExitRoute(selectedNode, { nodes, edges });
    if (exitRoute) {
      if (exitRoute.destZoneId == null) {
        actions.push({
          verb: "ESCAPE",
          cssClass: "verb-escape",
          label: "🚪 Escape to Freedom!",
          cypher: CypherActions.escape({ animalId })
        });
      } else {
        actions.push({
          verb: "ESCAPE",
          cssClass: "verb-escape",
          destZoneId: exitRoute.destZoneId,
          label: `🚪 Escape to Freedom! (via ${exitRoute.exitZone.props?.name})`,
          cypher: CypherActions.escape({ animalId, destZoneId: exitRoute.destZoneId })
        });
      }
    }

    // 2. CONNECTED ZONES: TRAVERSE, UNLOCK
    const visitedZones = new Set();
    const connectedEdges = edges.filter(
      (e) => e.type === "CONNECTS_TO" && (e.source === currentZone.id || e.target === currentZone.id)
    );

    for (const conn of connectedEdges) {
      const isOutgoing = conn.source === currentZone.id;
      const targetZoneId = isOutgoing ? conn.target : conn.source;
      const targetZone = nodeById.get(targetZoneId);
      if (!targetZone) continue;

      const cProps = conn.props || {};
      const isLocked = cProps.locked === true;
      const reqTrait = cProps.trait || null;
      const traitOk = !reqTrait || reqTrait === trait;

      // Special pathways (e.g. one-way vents or directional chutes) require specific trait or forward direction
      if (!isOutgoing && (reqTrait || cProps.oneWay)) continue;

      if (!isLocked && traitOk) {
        if (!visitedZones.has(targetZone.id)) {
          visitedZones.add(targetZone.id);
          const icon = cProps.icon || "➡️";
          actions.push({
            verb: "TRAVERSE",
            targetZoneId: targetZone.id,
            targetZoneName: targetZone.props?.name,
            label: `${icon} Move to ${targetZone.props?.name}`,
            cypher: CypherActions.traverse({ animalId, destZoneId: targetZone.id })
          });
        }
      } else if (isLocked) {
        const matchingKey = carriedItems.find((it) => it.props?.unlocks === cProps.lockType);
        const canBypass =
          (trait === "heavy" && (cProps.lockType === "pipe_valve" || cProps.lockType === "heavy_grate")) ||
          (trait === "lockpick" && (cProps.lockType === "cage_lock" || cProps.lockType === "padlock"));

        if (matchingKey || canBypass) {
          const lockNoun =
            cProps.lockType === "pipe_valve"
              ? "Pipe Valve"
              : cProps.lockType === "cage_lock"
              ? "Cage Lock"
              : cProps.lockType === "security_gate"
              ? "Security Gate"
              : "Lock";

          let lockVerb =
            cProps.lockType === "pipe_valve"
              ? "Turn"
              : cProps.lockType === "security_gate"
              ? "Swipe"
              : "Unlock with";

          let label;
          if (canBypass && !matchingKey) {
            if (cProps.lockType === "pipe_valve" && trait === "heavy") {
              label = `🔓 Force ${lockNoun} to ${targetZone.props?.name} (💪 Heavy)`;
            } else if (trait === "lockpick") {
              label = `🔓 Pick ${lockNoun} to ${targetZone.props?.name} (🔓 Lockpick)`;
            } else {
              label = `🔓 Bypass ${lockNoun} to ${targetZone.props?.name}`;
            }
          } else {
            label = `🔓 ${lockVerb} ${matchingKey.props?.name} on ${targetZone.props?.name} (${matchingKey.props?.emoji || "🔑"})`;
          }

          let consumeKeyId = null;
          if (matchingKey) {
            const otherLockedGates = edges.some(
              (e) => e.type === "CONNECTS_TO" && e.id !== conn.id && e.props?.locked && e.props?.lockType === cProps.lockType
            );
            const otherLockedContainers = nodes.some(
              (n) => (n.label === "Container" || (Array.isArray(n.labels) && n.labels.includes("Container"))) &&
                     n.props?.locked && n.props?.lockType === cProps.lockType
            );
            if (!otherLockedGates && !otherLockedContainers) {
              consumeKeyId = matchingKey.id;
            }
          }

          actions.push({
            verb: "UNLOCK",
            connId: conn.id,
            targetZoneId: targetZone.id,
            targetZoneName: targetZone.props?.name,
            cssClass: "verb-unlock",
            keyName: matchingKey?.props?.name || (trait === "heavy" ? "Heavy" : "Lockpick"),
            label,
            cypher: CypherActions.unlock({ connId: conn.id, animalId, keyId: consumeKeyId })
          });
        }
      }
    }

    // 3. ENTITIES IN SAME ROOM: TAKE (item), STEAL (guard item), TRADE (animal)
    const entitiesInRoom = edges
      .filter((e) => e.target === currentZone.id && e.type === "IN_ZONE" && e.source !== animalId)
      .map((e) => nodeById.get(e.source))
      .filter(Boolean);

    for (const ent of entitiesInRoom) {
      const entLabel = Array.isArray(ent.labels) ? ent.labels[0] : (ent.label || ent.labels);

      if (entLabel === "Item") {
        const itemUnlocks = ent.props?.unlocks;
        const isCargo = !itemUnlocks || itemUnlocks === "none" || itemUnlocks === "null";
        if (isCargo) {
          const hasCargo = carriedItems.some((ci) => {
            const u = ci.props?.unlocks;
            return !u || u === "none" || u === "null";
          });
          if (hasCargo) continue; // max 1 trade/cargo item limit
        }

        actions.push({
          verb: "TAKE",
          itemId: ent.id,
          itemName: ent.props?.name,
          label: `✋ Pick up ${ent.props?.emoji || ""} ${ent.props?.name}`,
          cypher: CypherActions.take({ animalId, itemId: ent.id })
        });
      } else if (entLabel === "Container") {
        const cProps = ent.props || {};
        if (cProps.locked) {
          const matchingKey = carriedItems.find((it) => it.props?.unlocks === cProps.lockType);
          const canPick =
            trait === "lockpick" &&
            (cProps.lockType === "safe_dial" || cProps.lockType === "cage_lock" || cProps.lockType === "padlock");
          const canSmash =
            trait === "heavy" &&
            (cProps.lockType === "heavy_grate" || cProps.lockType === "pipe_valve");

          if (matchingKey || canPick || canSmash) {
            let label = `🔓 Open ${cProps.name || "Container"}`;
            if (cProps.lockType === "coin_slot" && matchingKey) {
              label = `🪙 Insert ${matchingKey.props?.name || "Token"} into ${cProps.name || "Vending Machine"}`;
            } else if (cProps.lockType === "safe_dial") {
              label = `🔓 ${canPick ? "Crack" : "Open"} ${cProps.name || "Wall Safe"}`;
            } else if (cProps.lockType === "heavy_grate") {
              label = `${canSmash ? "💥 Smash" : "🪓 Pry Open"} ${cProps.name || "Crate"}`;
            } else if (cProps.lockType === "cage_lock" || cProps.lockType === "padlock") {
              label = `🔓 ${canPick ? "Pick" : "Unlock"} ${cProps.name || "Container"}`;
            }

            let consumeKeyId = null;
            if (matchingKey) {
              const otherLockedGates = edges.some(
                (e) => e.type === "CONNECTS_TO" && e.props?.locked && e.props?.lockType === cProps.lockType
              );
              const otherLockedContainers = nodes.some(
                (n) => (n.label === "Container" || (Array.isArray(n.labels) && n.labels.includes("Container"))) &&
                       n.id !== ent.id && n.props?.locked && n.props?.lockType === cProps.lockType
              );
              if (!otherLockedGates && !otherLockedContainers) {
                consumeKeyId = matchingKey.id;
              }
            }

            actions.push({
              verb: "UNLOCK",
              containerId: ent.id,
              containerName: cProps.name,
              zoneId: currentZone.id,
              cssClass: "verb-unlock",
              label,
              cypher: CypherActions.unlockContainer({
                containerId: ent.id,
                zoneId: currentZone.id,
                animalId,
                keyId: consumeKeyId
              })
            });
          }
        }
      } else if (entLabel === "Guard") {
        edges
          .filter((e) => e.source === ent.id && e.type === "CARRIES")
          .forEach((carryEdge) => {
            const item = nodeById.get(carryEdge.target);
            if (!item) return;
            actions.push({
              verb: "TAKE",
              itemId: item.id,
              itemName: item.props?.name,
              guardId: ent.id,
              guardName: ent.props?.name,
              carryEdgeId: carryEdge.id,
              label: `🥷 Steal ${item.props?.emoji || ""} ${item.props?.name} from ${ent.props?.name}`,
              cypher: CypherActions.steal({ animalId, carryEdgeId: carryEdge.id })
            });
          });
      } else if (entLabel === "Animal") {
        edges
          .filter((e) => e.source === ent.id && e.type === "WANTS")
          .forEach((wEdge) => {
            const wantedItem = carriedItems.find((ci) => ci.id === wEdge.target);
            if (!wantedItem) return;

            const partnerRewardEdge = edges.find((e) => e.source === ent.id && e.type === "CARRIES");
            const rewardItem = partnerRewardEdge ? nodeById.get(partnerRewardEdge.target) : null;

            actions.push({
              verb: "TRADE",
              cssClass: "verb-trade",
              partnerId: ent.id,
              partnerName: ent.props?.name,
              wantedItemId: wantedItem.id,
              rewardItemId: rewardItem ? rewardItem.id : null,
              label: rewardItem
                ? `🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name} (Get ${rewardItem.props?.emoji})`
                : `🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name}`,
              cypher: CypherActions.trade({
                animalId,
                wantedItemId: wantedItem.id,
                partnerId: ent.id,
                rewardItemId: rewardItem ? rewardItem.id : null
              })
            });
          });
      }
    }

    // 4. Hero Getaway Action (if the squad has 2+ animals and all unescaped animals can escape)
    const squadEscape = ActionResolver.evaluateSquadEscape({ nodes, edges });
    if (squadEscape.canAllEscape) {
      actions.unshift({
        verb: "SIGNAL_GETAWAY",
        cssClass: "verb-getaway hero-action",
        label: "🚨 SIGNAL THE GETAWAY! (All Squad Escape)",
        escapeRoutes: squadEscape.escapeRoutes,
        cypher: CypherActions.signalGetaway({ escapeRoutes: squadEscape.escapeRoutes })
      });
    }

    return {
      animalId,
      currentZone,
      carriedItems,
      wantedItems,
      isBlocked: false,
      isEscaped: false,
      actions,
      dropActions
    };
  }

  /**
   * Pathfinds to check if an animal has an unobstructed, trait-compatible route to any exit zone.
   *
   * @param {Object} animal - The animal node
   * @param {Object} graphSnapshot - { nodes: Array, edges: Array }
   * @returns {Object|null} { exitZone, path, destZoneId } or null if no route
   */
  static findExitRoute(animal, { nodes = [], edges = [] } = {}) {
    if (!animal) return null;
    const animalId = animal.id;
    const props = animal.props || {};
    const trait = props.trait || null;
    const isEscaped = Boolean(props.escaped);
    if (isEscaped) return null;

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const inZoneEdge = edges.find((e) => e.source === animalId && e.type === "IN_ZONE");
    const currentZone = inZoneEdge ? nodeById.get(inZoneEdge.target) : null;
    if (!currentZone) return null;

    const exitHasLockedGate = edges.some(
      (e) => e.type === "CONNECTS_TO" && e.props?.locked === true && (e.source === currentZone.id || e.target === currentZone.id)
    );
    if (currentZone.props?.isExit && currentZone.props?.locked !== true && !exitHasLockedGate) {
      return { exitZone: currentZone, path: [], destZoneId: null };
    }
    if (currentZone.props?.isExit) return null;

    const queue = [[currentZone.id, []]];
    const visited = new Set([currentZone.id]);

    while (queue.length > 0) {
      const [zoneId, path] = queue.shift();
      const zone = nodeById.get(zoneId);
      if (zone?.props?.isExit && zone.props?.locked !== true) {
        return { exitZone: zone, path, destZoneId: zone.id };
      }

      const conns = edges.filter(
        (e) => e.type === "CONNECTS_TO" && (e.source === zoneId || e.target === zoneId)
      );

      for (const conn of conns) {
        if (conn.props?.locked === true) continue;
        const isOut = conn.source === zoneId;
        const nextId = isOut ? conn.target : conn.source;
        const reqTrait = conn.props?.trait || null;
        if (reqTrait && reqTrait !== trait) continue;
        if (!isOut && reqTrait) continue;

        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push([nextId, [...path, nextId]]);
        }
      }
    }

    return null;
  }

  /**
   * Evaluates if all unescaped animals in the squad are unblocked and have clear routes to freedom.
   *
   * @param {Object} graphSnapshot - { nodes: Array, edges: Array }
   * @returns {Object} { canAllEscape: boolean, escapeRoutes: Object }
   */
  static evaluateSquadEscape({ nodes = [], edges = [] } = {}) {
    const animals = nodes.filter((n) => {
      const label = Array.isArray(n.labels) ? n.labels[0] : (n.label || n.labels);
      return label === "Animal";
    });

    const unescapedAnimals = animals.filter((a) => !a.props?.escaped);
    // Squad getaway triggers when multiple unescaped animals are in the squad
    if (unescapedAnimals.length < 2) {
      return { canAllEscape: false, escapeRoutes: {} };
    }

    const escapeRoutes = {};

    for (const animal of unescapedAnimals) {
      // 1. Check for unmet cravings (WANTS)
      const hasCravings = edges.some((e) => e.source === animal.id && e.type === "WANTS");
      if (hasCravings) {
        return { canAllEscape: false, escapeRoutes: {} };
      }

      // 2. Check path to exit
      const route = ActionResolver.findExitRoute(animal, { nodes, edges });
      if (!route) {
        return { canAllEscape: false, escapeRoutes: {} };
      }

      escapeRoutes[animal.id] = {
        animalId: animal.id,
        destZoneId: route.destZoneId,
        exitZone: route.exitZone,
        path: route.path
      };
    }

    return {
      canAllEscape: true,
      escapeRoutes
    };
  }

  /**
   * Helper that only returns the actionable array (for compatibility with simple callers).
   */
  static getAvailableActions(selectedNode, graphSnapshot) {
    return ActionResolver.resolve(selectedNode, graphSnapshot).actions;
  }

  /**
   * Resolves contextual status and unlockability for an inspected barrier.
   */
  static inspectBarrier(barrier, { nodes = [], edges = [] } = {}) {
    if (!barrier) return null;
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const edge = barrier.edge || {};
    const props = edge.props || {};
    const lockType = barrier.lockType || props.lockType || null;
    const isLocked = barrier.isLocked ?? barrier.locked ?? props.locked ?? false;
    const trait = barrier.trait || props.trait || null;

    const sourceZone = barrier.sourceZone || nodeById.get(edge.source);
    const targetZone = barrier.targetZone || nodeById.get(edge.target);

    // Find key item in zoo
    let keyItem = null;
    if (lockType) {
      keyItem = nodes.find(
        (n) => (n.label === "Item" || (Array.isArray(n.labels) && n.labels.includes("Item"))) &&
               n.props?.unlocks === lockType
      ) || null;
    }

    let carrierNode = null;
    let keyZoneNode = null;
    if (keyItem) {
      const carryEdge = edges.find((e) => e.type === "CARRIES" && e.target === keyItem.id);
      if (carryEdge) {
        carrierNode = nodeById.get(carryEdge.source) || null;
      } else {
        const inZoneEdge = edges.find((e) => e.type === "IN_ZONE" && e.source === keyItem.id);
        if (inZoneEdge) {
          keyZoneNode = nodeById.get(inZoneEdge.target) || null;
        }
      }
    }

    return {
      edgeId: edge.id,
      isLocked,
      lockType,
      trait,
      sourceZone,
      targetZone,
      keyItem,
      carrierNode,
      keyZoneNode
    };
  }
}
