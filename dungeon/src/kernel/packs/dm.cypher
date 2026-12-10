MERGE (p:KernelPack {name: 'dm'})
  ON CREATE SET p.description = 'Dungeon Master & autonomous swarm orchestration commands';

MATCH (p:KernelPack {name: 'dm'})
MERGE (m:Macro {verb: ':solve'})
  SET m.usage = ':solve [stop|--cypher|--expand|--step <dur>]',
      m.description = 'Run autonomous co-op swarm solver (supports --cypher, --expand, --step <dur>, stop)',
      m.mode = 'SYSTEM',
      m.systemAction = 'SOLVE_SWARM'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'dm'})
MERGE (m:Macro {verb: ':step'})
  SET m.usage = ':step [duration]',
      m.description = 'Set or inspect swarm turn step speed (e.g. :step 0.5, :step 200ms)',
      m.mode = 'SYSTEM',
      m.systemAction = 'SET_STEP_DELAY'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'dm'})
MERGE (m:Macro {verb: ':unlock_all'})
  SET m.usage = ':unlock_all',
      m.description = '[DM] Unlock every door in the current dungeon',
      m.mode = 'CYPHER',
      m.cypher = 'MATCH ()-[c:CONNECTS_TO]->() SET c.locked = false RETURN count(c) AS unlocked'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'dm'})
MERGE (m:Macro {verb: ':spawn_hero'})
  SET m.usage = ':spawn_hero <heroId> <name> <zoneId>',
      m.description = 'Spawn a new teammate into a target zone',
      m.mode = 'CYPHER',
      m.cypher = "MATCH (z:Zone {id: $zoneId}) CREATE (h:Hero {id: $heroId, name: $name, role: 'mercenary', glb: 'skeleton.glb', hp: 18, maxHp: 18})-[:IN_ZONE {slot: 'north_east'}]->(z) RETURN h.id AS id, h.name AS name"
MERGE (p)-[:CONTAINS]->(m)
MERGE (a0:Arg {macro: ':spawn_hero', pos: 0, name: 'heroId', kind: 'string'})
MERGE (a1:Arg {macro: ':spawn_hero', pos: 1, name: 'name', kind: 'string'})
MERGE (a2:Arg {macro: ':spawn_hero', pos: 2, name: 'zoneId', kind: 'zone'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a0)
MERGE (m)-[:HAS_ARG {pos: 1}]->(a1)
MERGE (m)-[:HAS_ARG {pos: 2}]->(a2);
