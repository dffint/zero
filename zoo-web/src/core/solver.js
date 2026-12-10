// src/core/solver.js
import { CypherActions } from "../cypher/actions.js";

/**
 * Pure TypeScript/JavaScript in-browser Breadth-First Search solver
 * for Zoo Escape level graphs across the 5 universal verbs:
 * (TRAVERSE, TAKE, TRADE, UNLOCK, ESCAPE).
 *
 * @param {Object} levelData - { nodes: Array, edges: Array }
 * @param {Object} options - { maxStates: number }
 * @returns {Object} {
 *   solvable: boolean,
 *   parMoves?: number,
 *   solutionSteps?: Array<{ actor: string, verb: string, target?: string, description: string, cypher: string }>,
 *   statesExplored: number,
 *   reason?: string
 * }
 */
export function solveLevel(levelData = {}, { maxStates = 100000 } = {}) {
  const rawNodes = levelData.nodes || [];
  const rawEdges = levelData.edges || [];

  const nodes = new Map(rawNodes.map((n) => [n.id, n]));
  const edges = rawEdges;

  function getNodeLabel(node) {
    if (!node) return "";
    const lbls = node.labels || node.label || [];
    return Array.isArray(lbls) ? lbls[0] || "" : String(lbls);
  }

  const animals = new Map();
  const guards = new Map();
  const containers = new Map();
  const items = new Map();
  const zones = new Map();

  for (const [nid, n] of nodes.entries()) {
    const lbl = getNodeLabel(n);
    if (lbl === "Animal") animals.set(nid, n);
    else if (lbl === "Guard") guards.set(nid, n);
    else if (lbl === "Container") containers.set(nid, n);
    else if (lbl === "Item") items.set(nid, n);
    else if (lbl === "Zone") zones.set(nid, n);
  }

  if (animals.size === 0) {
    return { solvable: false, statesExplored: 0, reason: "Level has no Animal nodes." };
  }

  const hasExit = Array.from(zones.values()).some((z) => {
    const isExit = z.props?.isExit;
    return isExit === true || isExit === "true";
  });

  if (!hasExit) {
    return { solvable: false, statesExplored: 0, reason: "Level has no Zone with isExit=true." };
  }

  const connectsEdges = edges.filter((e) => e.type === "CONNECTS_TO");

  // Initial state lookups
  const initAnimalZones = new Map();
  const initGuardZones = new Map();
  const initContainerZones = new Map();
  const initItemHolders = new Map(); // itemId -> [holderType, holderId]
  const initUnlockedEdges = new Set();
  const initUnlockedContainers = new Set();
  const initWants = new Set(); // string "animalId:itemId"

  for (const [cid, c] of containers.entries()) {
    if (!c.props?.locked) {
      initUnlockedContainers.add(cid);
    }
  }

  for (const e of edges) {
    const etype = e.type;
    const src = e.source;
    const dst = e.target;

    if (etype === "IN_ZONE") {
      if (animals.has(src)) initAnimalZones.set(src, dst);
      else if (guards.has(src)) initGuardZones.set(src, dst);
      else if (containers.has(src)) initContainerZones.set(src, dst);
      else if (items.has(src)) initItemHolders.set(src, ["zone", dst]);
    } else if (etype === "CARRIES") {
      if (items.has(dst)) {
        if (containers.has(src)) {
          if (initUnlockedContainers.has(src) && initContainerZones.has(src)) {
            initItemHolders.set(dst, ["zone", initContainerZones.get(src)]);
          } else {
            initItemHolders.set(dst, ["container", src]);
          }
        } else {
          initItemHolders.set(dst, ["entity", src]);
        }
      }
    } else if (etype === "CONNECTS_TO") {
      if (!e.props?.locked) {
        initUnlockedEdges.add(e.id);
      }
    } else if (etype === "WANTS") {
      initWants.add(`${src}:${dst}`);
    }
  }

  // Verify all animals are in a zone
  for (const [aid, an] of animals.entries()) {
    if (!initAnimalZones.has(aid)) {
      const name = an.props?.name || `Animal#${aid}`;
      return {
        solvable: false,
        statesExplored: 0,
        reason: `Animal '${name}' is not linked to any Zone via [:IN_ZONE].`
      };
    }
  }

  const startState = {
    animalZones: Array.from(initAnimalZones.entries()).sort((a, b) => a[0] - b[0]),
    animalEscaped: Array.from(animals.keys())
      .map((aid) => [aid, Boolean(animals.get(aid).props?.escaped)])
      .sort((a, b) => a[0] - b[0]),
    itemHolders: Array.from(initItemHolders.entries())
      .map(([iid, [htype, hid]]) => [iid, htype, hid])
      .sort((a, b) => a[0] - b[0]),
    unlockedEdges: Array.from(initUnlockedEdges).sort((a, b) => a - b),
    unlockedContainers: Array.from(initUnlockedContainers).sort((a, b) => a - b),
    activeWants: Array.from(initWants)
      .map((w) => w.split(":").map(Number))
      .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]))
  };

  function serializeState(s) {
    const az = s.animalZones.map(([a, z]) => `${a}:${z}`).join(",");
    const esc = s.animalEscaped.map(([a, e]) => `${a}:${e ? 1 : 0}`).join(",");
    const ih = s.itemHolders.map(([i, t, h]) => `${i}:${t}:${h}`).join(",");
    const ue = s.unlockedEdges.join(",");
    const uc = s.unlockedContainers.join(",");
    const w = s.activeWants.map(([a, i]) => `${a}:${i}`).join(",");
    return `az=${az}|esc=${esc}|ih=${ih}|ue=${ue}|uc=${uc}|w=${w}`;
  }

  const queue = [{ state: startState, path: [] }];
  let head = 0;
  const visited = new Set();
  visited.add(serializeState(startState));

  while (head < queue.length) {
    const { state, path } = queue[head++];

    // Periodic queue compaction
    if (head > 10000) {
      queue.splice(0, head);
      head = 0;
    }

    if (visited.size > maxStates) {
      return {
        solvable: false,
        statesExplored: visited.size,
        reason: `Search exceeded ${maxStates} states without finding an exit.`
      };
    }

    const escapedMap = new Map(state.animalEscaped);
    let allEscaped = true;
    for (const esc of escapedMap.values()) {
      if (!esc) {
        allEscaped = false;
        break;
      }
    }

    if (allEscaped) {
      return {
        solvable: true,
        parMoves: path.length,
        solutionSteps: path,
        statesExplored: visited.size
      };
    }

    const azMap = new Map(state.animalZones);
    const ihMap = new Map(state.itemHolders.map(([iid, htype, hid]) => [iid, [htype, hid]]));
    const unlockedSet = new Set(state.unlockedEdges);
    const unlockedContainersSet = new Set(state.unlockedContainers);
    const wantsSet = new Set(state.activeWants.map(([a, i]) => `${a}:${i}`));
    const blockedAnimals = new Set(state.activeWants.map(([a]) => a));

    // Generate moves for each unescaped animal
    for (const [aid, animal] of animals.entries()) {
      if (escapedMap.get(aid)) continue;

      const aprops = animal.props || {};
      const aname = aprops.name || `Animal#${aid}`;
      const atrait = aprops.trait || null;
      const currZoneId = azMap.get(aid);
      const currZone = zones.get(currZoneId) || {};
      const zname = currZone.props?.name || `Zone#${currZoneId}`;

      const carriedItems = [];
      for (const [iid, [htype, hid]] of ihMap.entries()) {
        if (htype === "entity" && hid === aid) {
          carriedItems.push(iid);
        }
      }

      // Animals with unsatisfied desires are blocked
      if (blockedAnimals.has(aid)) continue;

      // 1. VERB: ESCAPE
      const isExit = currZone.props?.isExit === true || currZone.props?.isExit === "true";
      if (isExit) {
        const nextEsc = new Map(escapedMap);
        nextEsc.set(aid, true);

        const nextState = {
          animalZones: state.animalZones,
          animalEscaped: Array.from(nextEsc.entries()).sort((a, b) => a[0] - b[0]),
          itemHolders: state.itemHolders,
          unlockedEdges: state.unlockedEdges,
          unlockedContainers: state.unlockedContainers,
          activeWants: state.activeWants
        };

        const key = serializeState(nextState);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({
            state: nextState,
            path: [
              ...path,
              {
                actor: aname,
                verb: "ESCAPE",
                target: zname,
                description: `[ESCAPE] ${aname} escapes through ${zname}!`,
                cypher: CypherActions.escape({ animalId: aid })
              }
            ]
          });
        }
      }

      // 2. VERB: TRAVERSE & UNLOCK GATES
      for (const conn of connectsEdges) {
        const cid = conn.id;
        const src = conn.source;
        const dst = conn.target;
        const cprops = conn.props || {};
        const isLocked = !unlockedSet.has(cid);

        // 2A. TRAVERSE
        if (!isLocked) {
          let reqTrait = cprops.trait;
          if (reqTrait === "standard") reqTrait = null;

          // Outgoing traversal
          if (src === currZoneId && (!reqTrait || reqTrait === atrait)) {
            const destZone = zones.get(dst);
            const destName = destZone?.props?.name || `Zone#${dst}`;
            const nextAz = new Map(azMap);
            nextAz.set(aid, dst);

            const nextState = {
              animalZones: Array.from(nextAz.entries()).sort((a, b) => a[0] - b[0]),
              animalEscaped: state.animalEscaped,
              itemHolders: state.itemHolders,
              unlockedEdges: state.unlockedEdges,
              unlockedContainers: state.unlockedContainers,
              activeWants: state.activeWants
            };

            const key = serializeState(nextState);
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({
                state: nextState,
                path: [
                  ...path,
                  {
                    actor: aname,
                    verb: "TRAVERSE",
                    target: destName,
                    description: `[TRAVERSE] ${aname} moves ${zname} -> ${destName}`,
                    cypher: CypherActions.traverse({ animalId: aid, destZoneId: dst })
                  }
                ]
              });
            }
          }

          // Incoming traversal (standard corridors without one-way trait)
          if (dst === currZoneId && !reqTrait && !cprops.oneWay) {
            const destZone = zones.get(src);
            const destName = destZone?.props?.name || `Zone#${src}`;
            const nextAz = new Map(azMap);
            nextAz.set(aid, src);

            const nextState = {
              animalZones: Array.from(nextAz.entries()).sort((a, b) => a[0] - b[0]),
              animalEscaped: state.animalEscaped,
              itemHolders: state.itemHolders,
              unlockedEdges: state.unlockedEdges,
              unlockedContainers: state.unlockedContainers,
              activeWants: state.activeWants
            };

            const key = serializeState(nextState);
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({
                state: nextState,
                path: [
                  ...path,
                  {
                    actor: aname,
                    verb: "TRAVERSE",
                    target: destName,
                    description: `[TRAVERSE] ${aname} moves ${zname} -> ${destName}`,
                    cypher: CypherActions.traverse({ animalId: aid, destZoneId: src })
                  }
                ]
              });
            }
          }
        }

        // 2B. UNLOCK GATE (from either side of a locked gate)
        if (isLocked && (src === currZoneId || dst === currZoneId)) {
          const lockType = cprops.lockType;
          const matchingKeys = carriedItems.filter(
            (iid) => items.get(iid)?.props?.unlocks === lockType
          );

          const canBypass =
            (atrait === "heavy" && (lockType === "pipe_valve" || lockType === "heavy_grate")) ||
            (atrait === "lockpick" && (lockType === "cage_lock" || lockType === "padlock"));

          if (matchingKeys.length > 0 || canBypass) {
            const otherId = src === currZoneId ? dst : src;
            const otherName = zones.get(otherId)?.props?.name || `Zone#${otherId}`;
            const nextUnlocked = Array.from(new Set([...state.unlockedEdges, cid])).sort((a, b) => a - b);
            const nextIh = new Map(ihMap);

            let keyConsumed = false;
            let keyIid = null;
            if (matchingKeys.length > 0) {
              keyIid = matchingKeys[0];
              const remGates = connectsEdges.filter(
                (e) =>
                  e.props?.locked &&
                  e.props?.lockType === lockType &&
                  !nextUnlocked.includes(e.id)
              );
              const remConts = Array.from(containers.entries()).filter(
                ([conId, cnode]) =>
                  cnode.props?.locked &&
                  cnode.props?.lockType === lockType &&
                  !unlockedContainersSet.has(conId)
              );
              if (remGates.length === 0 && remConts.length === 0) {
                nextIh.delete(keyIid);
                keyConsumed = true;
              }
            }

            const nextState = {
              animalZones: state.animalZones,
              animalEscaped: state.animalEscaped,
              itemHolders: Array.from(nextIh.entries())
                .map(([k, [htype, hid]]) => [k, htype, hid])
                .sort((a, b) => a[0] - b[0]),
              unlockedEdges: nextUnlocked,
              unlockedContainers: state.unlockedContainers,
              activeWants: state.activeWants
            };

            const method = matchingKeys.length > 0
              ? items.get(matchingKeys[0])?.props?.name || "Key"
              : `${atrait} trait`;

            const key = serializeState(nextState);
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({
                state: nextState,
                path: [
                  ...path,
                  {
                    actor: aname,
                    verb: "UNLOCK",
                    target: otherName,
                    description: `[UNLOCK] ${aname} unlocks ${otherName} using ${method}`,
                    cypher: CypherActions.unlock({
                      connId: cid,
                      animalId: aid,
                      keyId: keyConsumed ? keyIid : null
                    })
                  }
                ]
              });
            }
          }
        }
      }

      // 2C. UNLOCK CONTAINER in currZoneId
      for (const [cid, cnode] of containers.entries()) {
        if (initContainerZones.get(cid) === currZoneId && !unlockedContainersSet.has(cid)) {
          const cprops = cnode.props || {};
          const clockType = cprops.lockType;
          const cname = cprops.name || "Container";

          const matchingKeys = carriedItems.filter(
            (iid) => items.get(iid)?.props?.unlocks === clockType
          );

          const canPick = atrait === "lockpick" && ["safe_dial", "cage_lock", "padlock"].includes(clockType);
          const canSmash = atrait === "heavy" && ["heavy_grate", "pipe_valve"].includes(clockType);

          if (matchingKeys.length > 0 || canPick || canSmash) {
            const nextUc = Array.from(new Set([...state.unlockedContainers, cid])).sort((a, b) => a - b);
            const nextIh = new Map(ihMap);

            // Drop carried items from container into room
            for (const [ciid, [htype, hid]] of ihMap.entries()) {
              if (htype === "container" && hid === cid) {
                nextIh.set(ciid, ["zone", currZoneId]);
              }
            }

            let keyConsumed = false;
            let keyIid = null;
            if (matchingKeys.length > 0) {
              keyIid = matchingKeys[0];
              const remGates = connectsEdges.filter(
                (e) =>
                  e.props?.locked &&
                  e.props?.lockType === clockType &&
                  !unlockedSet.has(e.id)
              );
              const remConts = Array.from(containers.entries()).filter(
                ([conId, conNode]) =>
                  conNode.props?.locked &&
                  conNode.props?.lockType === clockType &&
                  !nextUc.includes(conId)
              );
              if (remGates.length === 0 && remConts.length === 0) {
                nextIh.delete(keyIid);
                keyConsumed = true;
              }
            }

            const nextState = {
              animalZones: state.animalZones,
              animalEscaped: state.animalEscaped,
              itemHolders: Array.from(nextIh.entries())
                .map(([k, [htype, hid]]) => [k, htype, hid])
                .sort((a, b) => a[0] - b[0]),
              unlockedEdges: state.unlockedEdges,
              unlockedContainers: nextUc,
              activeWants: state.activeWants
            };

            const method = matchingKeys.length > 0
              ? items.get(matchingKeys[0])?.props?.name || "Key"
              : `${atrait} trait`;

            const key = serializeState(nextState);
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({
                state: nextState,
                path: [
                  ...path,
                  {
                    actor: aname,
                    verb: "UNLOCK",
                    target: cname,
                    description: `[UNLOCK] ${aname} opens ${cname} using ${method}`,
                    cypher: CypherActions.unlockContainer({
                      containerId: cid,
                      zoneId: currZoneId,
                      animalId: aid,
                      keyId: keyConsumed ? keyIid : null
                    })
                  }
                ]
              });
            }
          }
        }
      }

      // 3. VERB: TAKE (loose items in room OR steal from guard in room)
      for (const [iid, [htype, hid]] of ihMap.entries()) {
        const itemNode = items.get(iid);
        const iname = itemNode?.props?.name || `Item#${iid}`;
        let canTake = false;
        let actionDesc = "";
        let takeCypher = "";

        if (htype === "zone" && hid === currZoneId) {
          canTake = true;
          actionDesc = `[TAKE] ${aname} picks up ${iname} in ${zname}`;
          takeCypher = CypherActions.take({ animalId: aid, itemId: iid });
        } else if (htype === "entity" && guards.has(hid) && initGuardZones.get(hid) === currZoneId) {
          const gname = guards.get(hid)?.props?.name || "Guard";
          canTake = true;
          actionDesc = `[TAKE] ${aname} steals ${iname} from ${gname} in ${zname}`;
          const carryEdge = edges.find((e) => e.type === "CARRIES" && e.source === hid && e.target === iid);
          if (carryEdge) {
            takeCypher = CypherActions.steal({ animalId: aid, carryEdgeId: carryEdge.id });
          } else {
            takeCypher = CypherActions.take({ animalId: aid, itemId: iid });
          }
        }

        if (canTake) {
          // Enforce 1-cargo capacity limit on trade goods
          const iUnlocks = itemNode?.props?.unlocks;
          const isCargo = !iUnlocks || iUnlocks === "none" || iUnlocks === "null";
          if (isCargo) {
            const hasCargo = carriedItems.some((ci) => {
              const u = items.get(ci)?.props?.unlocks;
              return !u || u === "none" || u === "null";
            });
            if (hasCargo) continue;
          }

          const nextIh = new Map(ihMap);
          nextIh.set(iid, ["entity", aid]);

          const nextState = {
            animalZones: state.animalZones,
            animalEscaped: state.animalEscaped,
            itemHolders: Array.from(nextIh.entries())
              .map(([k, [t, h]]) => [k, t, h])
              .sort((a, b) => a[0] - b[0]),
            unlockedEdges: state.unlockedEdges,
            unlockedContainers: state.unlockedContainers,
            activeWants: state.activeWants
          };

          const key = serializeState(nextState);
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({
              state: nextState,
              path: [
                ...path,
                {
                  actor: aname,
                  verb: "TAKE",
                  target: iname,
                  description: actionDesc,
                  cypher: takeCypher
                }
              ]
            });
          }
        }
      }

      // 4. VERB: TRADE (partner animal in same room wants an item we carry)
      for (const [pid, partner] of animals.entries()) {
        if (pid === aid || escapedMap.get(pid) || azMap.get(pid) !== currZoneId) {
          continue;
        }

        const pname = partner.props?.name || `Animal#${pid}`;
        const partnerItems = [];
        for (const [iid, [htype, hid]] of ihMap.entries()) {
          if (htype === "entity" && hid === pid) {
            partnerItems.push(iid);
          }
        }

        for (const wantedId of carriedItems) {
          const wantKey = `${pid}:${wantedId}`;
          if (!wantsSet.has(wantKey)) continue;

          const wname = items.get(wantedId)?.props?.name || "Item";
          const newWants = state.activeWants.filter(([a, i]) => !(a === pid && i === wantedId));

          if (partnerItems.length > 0) {
            for (const rewardId of partnerItems) {
              const rname = items.get(rewardId)?.props?.name || "Reward";
              const nextIh = new Map(ihMap);
              nextIh.set(wantedId, ["entity", pid]);
              nextIh.set(rewardId, ["entity", aid]);

              const nextState = {
                animalZones: state.animalZones,
                animalEscaped: state.animalEscaped,
                itemHolders: Array.from(nextIh.entries())
                  .map(([k, [t, h]]) => [k, t, h])
                  .sort((a, b) => a[0] - b[0]),
                unlockedEdges: state.unlockedEdges,
                unlockedContainers: state.unlockedContainers,
                activeWants: newWants
              };

              const key = serializeState(nextState);
              if (!visited.has(key)) {
                visited.add(key);
                queue.push({
                  state: nextState,
                  path: [
                    ...path,
                    {
                      actor: aname,
                      verb: "TRADE",
                      target: pname,
                      description: `[TRADE] ${aname} trades ${wname} to ${pname} for ${rname}`,
                      cypher: CypherActions.trade({
                        animalId: aid,
                        wantedItemId: wantedId,
                        partnerId: pid,
                        rewardItemId: rewardId
                      })
                    }
                  ]
                });
              }
            }
          } else {
            const nextIh = new Map(ihMap);
            nextIh.set(wantedId, ["entity", pid]);

            const nextState = {
              animalZones: state.animalZones,
              animalEscaped: state.animalEscaped,
              itemHolders: Array.from(nextIh.entries())
                .map(([k, [t, h]]) => [k, t, h])
                .sort((a, b) => a[0] - b[0]),
              unlockedEdges: state.unlockedEdges,
              unlockedContainers: state.unlockedContainers,
              activeWants: newWants
            };

            const key = serializeState(nextState);
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({
                state: nextState,
                path: [
                  ...path,
                  {
                    actor: aname,
                    verb: "TRADE",
                    target: pname,
                    description: `[TRADE] ${aname} gives ${wname} to ${pname}`,
                    cypher: CypherActions.trade({
                      animalId: aid,
                      wantedItemId: wantedId,
                      partnerId: pid,
                      rewardItemId: null
                    })
                  }
                ]
              });
            }
          }
        }
      }
    }
  }

  return {
    solvable: false,
    statesExplored: visited.size,
    reason: "Deadlock: No valid sequence of moves allows all animals to reach an exit."
  };
}
