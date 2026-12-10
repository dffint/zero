CREATE (pack_dm:KernelPack {name: 'dm', description: 'Dungeon Master & autonomous swarm orchestration commands'});
CREATE (m_solve:Macro {verb: ':solve', usage: ':solve [stop|--cypher|--expand|--step <dur>]', description: 'Run autonomous co-op swarm solver (supports --cypher, --expand, --step <dur>, stop)', mode: 'SYSTEM', systemAction: 'SOLVE_SWARM'});
MATCH (p:KernelPack {name:'dm'}), (m:Macro {verb:':solve'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_step:Macro {verb: ':step', usage: ':step [duration]', description: 'Set or inspect swarm turn step speed (e.g. :step 0.5, :step 200ms)', mode: 'SYSTEM', systemAction: 'SET_STEP_DELAY'});
MATCH (p:KernelPack {name:'dm'}), (m:Macro {verb:':step'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_unlock_all:Macro {verb: ':unlock_all', usage: ':unlock_all', description: '[DM] Unlock every door in the current dungeon', mode: 'CYPHER', cypher: 'MATCH ()-[c:CONNECTS_TO]->() SET c.locked = false RETURN count(c) AS unlocked'});
MATCH (p:KernelPack {name:'dm'}), (m:Macro {verb:':unlock_all'}) CREATE (p)-[:CONTAINS]->(m);
MATCH (m:Macro {verb: ':spawn_hero'}) DETACH DELETE m;
CREATE (m:Macro {
  verb: ':spawn_hero',
  usage: ':spawn_hero <heroId> <name> <zoneId>',
  description: 'Spawn a new teammate into a target zone',
  mode: 'CYPHER',
  cypher: "MATCH (z:Zone {id: $zoneId}) CREATE (h:Hero {id: $heroId, name: $name, role: 'mercenary', glb: 'skeleton.glb', hp: 18, maxHp: 18})-[:IN_ZONE {slot: 'north_east'}]->(z) RETURN h.id AS id, h.name AS name"
})
CREATE (a0:Arg {pos: 0, name: 'heroId', kind: 'string'})
CREATE (a1:Arg {pos: 1, name: 'name', kind: 'string'})
CREATE (a2:Arg {pos: 2, name: 'zoneId', kind: 'zone'})
CREATE (m)-[:HAS_ARG {pos: 0}]->(a0)
CREATE (m)-[:HAS_ARG {pos: 1}]->(a1)
CREATE (m)-[:HAS_ARG {pos: 2}]->(a2)
WITH m
OPTIONAL MATCH (p:KernelPack {name: 'dm'})
FOREACH (_ IN CASE WHEN p IS NOT NULL THEN [1] ELSE [] END | CREATE (p)-[:CONTAINS]->(m))
RETURN m.verb AS verb;
