CREATE (pack_core:KernelPack {name: 'core', description: 'Standard hero movement, inventory & kernel management commands'});
CREATE (m_obs:Macro {verb: ':obs', usage: ':obs', description: 'Inspect active hero room, inventory & valid commands', mode: 'OBSERVE'});
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':obs'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_move:Macro {verb: ':move', usage: ':move <targetId>', description: 'Move active hero to an adjacent zone', mode: 'COMMAND', commandType: 'MOVE'});
CREATE (a_move_0:Arg {pos: 0, name: 'targetId', kind: 'zone'});
MATCH (m:Macro {verb:':move'}), (a:Arg {pos:0, name:'targetId'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':move'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_take:Macro {verb: ':take', usage: ':take <targetId>', description: 'Pick up an item in the current room', mode: 'COMMAND', commandType: 'TAKE'});
CREATE (a_take_0:Arg {pos: 0, name: 'targetId', kind: 'item'});
MATCH (m:Macro {verb:':take'}), (a:Arg {pos:0, name:'targetId'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':take'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_drop:Macro {verb: ':drop', usage: ':drop <targetId>', description: 'Drop a carried item onto the current floor', mode: 'COMMAND', commandType: 'DROP'});
CREATE (a_drop_0:Arg {pos: 0, name: 'targetId', kind: 'item'});
MATCH (m:Macro {verb:':drop'}), (a:Arg {pos:0, name:'targetId'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':drop'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_trade:Macro {verb: ':trade', usage: ':trade <targetId> <recipientId>', description: 'Give a carried item to a co-located teammate', mode: 'COMMAND', commandType: 'TRADE'});
CREATE (a_trade_0:Arg {pos: 0, name: 'targetId', kind: 'item'});
CREATE (a_trade_1:Arg {pos: 1, name: 'recipientId', kind: 'hero'});
MATCH (m:Macro {verb:':trade'}), (a:Arg {pos:0, name:'targetId'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (m:Macro {verb:':trade'}), (a:Arg {pos:1, name:'recipientId'}) CREATE (m)-[:HAS_ARG {pos:1}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':trade'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_unlock:Macro {verb: ':unlock', usage: ':unlock <targetId>', description: 'Unlock a door to target zone using a carried key', mode: 'COMMAND', commandType: 'UNLOCK'});
CREATE (a_unlock_0:Arg {pos: 0, name: 'targetId', kind: 'zone'});
MATCH (m:Macro {verb:':unlock'}), (a:Arg {pos:0, name:'targetId'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':unlock'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_load:Macro {verb: ':load', usage: ':load <seed> [rooms]', description: 'Generate and load a fresh procedural dungeon floor', mode: 'LOAD_LEVEL'});
CREATE (a_load_0:Arg {pos: 0, name: 'seed', kind: 'string'});
CREATE (a_load_1:Arg {pos: 1, name: 'rooms', kind: 'number'});
MATCH (m:Macro {verb:':load'}), (a:Arg {pos:0, name:'seed'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (m:Macro {verb:':load'}), (a:Arg {pos:1, name:'rooms'}) CREATE (m)-[:HAS_ARG {pos:1}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':load'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_roster:Macro {verb: ':roster', usage: ':roster', description: 'List all heroes, HP, and current room locations', mode: 'CYPHER', cypher: 'MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id'});
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':roster'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_ls_kernels:Macro {verb: ':ls_kernels', usage: ':ls_kernels', description: 'List loaded :KernelPack groups and available packs', mode: 'SYSTEM', systemAction: 'LS_KERNELS'});
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':ls_kernels'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_load_kernel:Macro {verb: ':load_kernel', usage: ':load_kernel <pack>', description: 'Hot-load a macro pack into the live graph', mode: 'SYSTEM', systemAction: 'LOAD_KERNEL'});
CREATE (a_load_kernel_0:Arg {pos: 0, name: 'pack', kind: 'string'});
MATCH (m:Macro {verb:':load_kernel'}), (a:Arg {pos:0, name:'pack'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':load_kernel'}) CREATE (p)-[:CONTAINS]->(m);
CREATE (m_save_kernel:Macro {verb: ':save_kernel', usage: ':save_kernel [packName]', description: 'Serialize active :Macro AST nodes into a reusable .cypher script', mode: 'SYSTEM', systemAction: 'SAVE_KERNEL'});
CREATE (a_save_kernel_0:Arg {pos: 0, name: 'packName', kind: 'string'});
MATCH (m:Macro {verb:':save_kernel'}), (a:Arg {pos:0, name:'packName'}) CREATE (m)-[:HAS_ARG {pos:0}]->(a);
MATCH (p:KernelPack {name:'core'}), (m:Macro {verb:':save_kernel'}) CREATE (p)-[:CONTAINS]->(m);


CREATE (pack_dm:KernelPack {name: 'dm', description: 'Dungeon Master & autonomous swarm orchestration commands'});
CREATE (m_solve:Macro {verb: ':solve', usage: ':solve', description: 'Run autonomous co-op swarm solver on the current floor', mode: 'SYSTEM', systemAction: 'SOLVE_SWARM'});
MATCH (p:KernelPack {name:'dm'}), (m:Macro {verb:':solve'}) CREATE (p)-[:CONTAINS]->(m);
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
