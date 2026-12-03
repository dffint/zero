// src/cypher/actions.js

/**
 * Standardized, parameterized Cypher statements for all player actions.
 */
export const CypherActions = {
  /**
   * Drops an item from an animal's inventory into the current zone.
   */
  drop: ({ animalId, itemId, zoneId }) => {
    if (animalId == null || itemId == null || zoneId == null) {
      throw new Error(`drop requires animalId, itemId, and zoneId. Received: ${JSON.stringify({ animalId, itemId, zoneId })}`);
    }
    return `MATCH (a:Animal)-[c:CARRIES]->(i:Item),(z:Zone) WHERE id(a)=${animalId} AND id(i)=${itemId} AND id(z)=${zoneId} DELETE c CREATE (i)-[:IN_ZONE]->(z);`;
  },

  /**
   * Sets the animal as successfully escaped to freedom.
   * If destZoneId is provided (e.g. multi-room pathfinding escape), updates IN_ZONE to the exit zone.
   */
  escape: ({ animalId, destZoneId = null }) => {
    if (animalId == null) throw new Error("escape requires animalId");
    if (destZoneId != null) {
      return `MATCH (a:Animal)-[r:IN_ZONE]->(z), (dest:Zone) WHERE id(a)=${animalId} AND id(dest)=${destZoneId} DELETE r CREATE (a)-[:IN_ZONE]->(dest) SET a.escaped=true, a.atGate=null;`;
    }
    return `MATCH (a:Animal) WHERE id(a)=${animalId} SET a.escaped=true, a.atGate=null;`;
  },

  /**
   * Triggers a simultaneous squad getaway breakout for all specified animals.
   * Parameter escapeRoutes can be an Array of { animalId, destZoneId } or an Object keyed by animalId.
   */
  signalGetaway: ({ escapeRoutes = {} } = {}) => {
    const list = Array.isArray(escapeRoutes) ? escapeRoutes : Object.values(escapeRoutes);
    if (!list || list.length === 0) {
      throw new Error("signalGetaway requires at least one animal escape route");
    }
    return list
      .map(({ animalId, destZoneId }) => {
        if (animalId == null) {
          throw new Error("signalGetaway requires animalId for each escaping animal");
        }
        if (destZoneId != null) {
          return `MATCH (a:Animal)-[r:IN_ZONE]->(z), (dest:Zone) WHERE id(a)=${animalId} AND id(dest)=${destZoneId} DELETE r CREATE (a)-[:IN_ZONE]->(dest) SET a.escaped=true, a.atGate=null;`;
        }
        return `MATCH (a:Animal) WHERE id(a)=${animalId} SET a.escaped=true, a.atGate=null;`;
      })
      .join(" ");
  },

  /**
   * Moves an animal from their current zone to an adjacent connected zone.
   */
  traverse: ({ animalId, destZoneId }) => {
    if (animalId == null || destZoneId == null) {
      throw new Error(`traverse requires animalId and destZoneId. Received: ${JSON.stringify({ animalId, destZoneId })}`);
    }
    return `MATCH (a:Animal)-[r:IN_ZONE]->(z) WHERE id(a)=${animalId} MATCH (dest:Zone) WHERE id(dest)=${destZoneId} SET a.atGate=null DELETE r CREATE (a)-[:IN_ZONE]->(dest);`;
  },

  /**
   * Approaches a locked gate or barrier.
   */
  approachLock: ({ animalId, connId }) => {
    if (animalId == null || connId == null) {
      throw new Error(`approachLock requires animalId and connId. Received: ${JSON.stringify({ animalId, connId })}`);
    }
    return `MATCH (a:Animal) WHERE id(a)=${animalId} SET a.atGate=${connId};`;
  },

  /**
   * Unlocks a locked connection and adjacent zone using a carried key.
   * If keyId is provided, consumes the key by deleting the Item node from the graph.
   */
  unlock: ({ connId, animalId, keyId = null }) => {
    if (connId == null || animalId == null) {
      throw new Error(`unlock requires connId and animalId. Received: ${JSON.stringify({ connId, animalId })}`);
    }
    if (keyId != null) {
      return `MATCH (z1)-[c:CONNECTS_TO]->(z2), (a:Animal), (k:Item) WHERE id(c)=${connId} AND id(a)=${animalId} AND id(k)=${keyId} SET c.locked=false, z2.locked=false, a.atGate=${connId} DETACH DELETE k;`;
    }
    return `MATCH (z1)-[c:CONNECTS_TO]->(z2), (a:Animal) WHERE id(c)=${connId} AND id(a)=${animalId} SET c.locked=false, z2.locked=false, a.atGate=${connId};`;
  },

  /**
   * Unlocks a container in a zone, dropping any item it carries onto the room floor.
   * If animalId and keyId are provided, consumes the key by deleting the Item node from the graph.
   */
  unlockContainer: ({ containerId, zoneId, animalId = null, keyId = null }) => {
    if (containerId == null || zoneId == null) {
      throw new Error(`unlockContainer requires containerId and zoneId. Received: ${JSON.stringify({ containerId, zoneId })}`);
    }
    if (animalId != null && keyId != null) {
      return `MATCH (c:Container)-[r:CARRIES]->(i:Item),(z:Zone), (a:Animal), (k:Item) WHERE id(c)=${containerId} AND id(z)=${zoneId} AND id(a)=${animalId} AND id(k)=${keyId} DELETE r CREATE (i)-[:IN_ZONE]->(z) SET c.locked=false DETACH DELETE k;`;
    }
    return `MATCH (c:Container)-[r:CARRIES]->(i:Item),(z:Zone) WHERE id(c)=${containerId} AND id(z)=${zoneId} DELETE r CREATE (i)-[:IN_ZONE]->(z) SET c.locked=false;`;
  },

  /**
   * Picks up a loose item from the current zone.
   */
  take: ({ animalId, itemId }) => {
    if (animalId == null || itemId == null) {
      throw new Error(`take requires animalId and itemId. Received: ${JSON.stringify({ animalId, itemId })}`);
    }
    return `MATCH (a:Animal),(i:Item)-[r:IN_ZONE]->(z) WHERE id(a)=${animalId} AND id(i)=${itemId} DELETE r CREATE (a)-[:CARRIES]->(i);`;
  },

  /**
   * Steals an item from a guard.
   */
  steal: ({ animalId, carryEdgeId }) => {
    if (animalId == null || carryEdgeId == null) {
      throw new Error(`steal requires animalId and carryEdgeId. Received: ${JSON.stringify({ animalId, carryEdgeId })}`);
    }
    return `MATCH (a:Animal),(g:Guard)-[c:CARRIES]->(i:Item) WHERE id(a)=${animalId} AND id(c)=${carryEdgeId} DELETE c CREATE (a)-[:CARRIES]->(i);`;
  },

  /**
   * Trades a wanted item to another animal, optionally receiving a reward item in exchange.
   */
  trade: ({ animalId, wantedItemId, partnerId, rewardItemId = null }) => {
    if (animalId == null || wantedItemId == null || partnerId == null) {
      throw new Error(`trade requires animalId, wantedItemId, and partnerId. Received: ${JSON.stringify({ animalId, wantedItemId, partnerId })}`);
    }
    if (rewardItemId != null) {
      return `MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want),(p)-[c2:CARRIES]->(rew:Item) WHERE id(a)=${animalId} AND id(want)=${wantedItemId} AND id(p)=${partnerId} AND id(rew)=${rewardItemId} DELETE c1,c2,w CREATE (p)-[:CARRIES]->(want),(a)-[:CARRIES]->(rew),(a)-[:ALLIED_WITH]->(p);`;
    }
    return `MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want) WHERE id(a)=${animalId} AND id(want)=${wantedItemId} AND id(p)=${partnerId} DELETE c1,w CREATE (p)-[:CARRIES]->(want),(a)-[:ALLIED_WITH]->(p);`;
  }
};
