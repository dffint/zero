MERGE (p:KernelPack {name: 'core'})
  ON CREATE SET p.description = 'Standard hero movement, inventory & kernel management commands';

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':obs'})
  SET m.usage = ':obs',
      m.description = 'Inspect active hero room, inventory & valid commands',
      m.mode = 'OBSERVE'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':move'})
  SET m.usage = ':move <targetId>',
      m.description = 'Move active hero to an adjacent zone',
      m.mode = 'COMMAND',
      m.commandType = 'MOVE'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':move', pos: 0, name: 'targetId', kind: 'zone'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':take'})
  SET m.usage = ':take <targetId>',
      m.description = 'Pick up an item in the current room',
      m.mode = 'COMMAND',
      m.commandType = 'TAKE'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':take', pos: 0, name: 'targetId', kind: 'item'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':drop'})
  SET m.usage = ':drop <targetId>',
      m.description = 'Drop a carried item onto the current floor',
      m.mode = 'COMMAND',
      m.commandType = 'DROP'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':drop', pos: 0, name: 'targetId', kind: 'item'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':trade'})
  SET m.usage = ':trade <targetId> <recipientId>',
      m.description = 'Give a carried item to a co-located teammate',
      m.mode = 'COMMAND',
      m.commandType = 'TRADE'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a0:Arg {macro: ':trade', pos: 0, name: 'targetId', kind: 'item'})
MERGE (a1:Arg {macro: ':trade', pos: 1, name: 'recipientId', kind: 'hero'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a0)
MERGE (m)-[:HAS_ARG {pos: 1}]->(a1);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':unlock'})
  SET m.usage = ':unlock <targetId>',
      m.description = 'Unlock a door to target zone using a carried key',
      m.mode = 'COMMAND',
      m.commandType = 'UNLOCK'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':unlock', pos: 0, name: 'targetId', kind: 'zone'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':load'})
  SET m.usage = ':load <seed> [rooms]',
      m.description = 'Generate and load a fresh procedural dungeon floor',
      m.mode = 'LOAD_LEVEL'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a0:Arg {macro: ':load', pos: 0, name: 'seed', kind: 'string'})
MERGE (a1:Arg {macro: ':load', pos: 1, name: 'rooms', kind: 'number'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a0)
MERGE (m)-[:HAS_ARG {pos: 1}]->(a1);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':roster'})
  SET m.usage = ':roster',
      m.description = 'List all heroes, HP, and current room locations',
      m.mode = 'CYPHER',
      m.cypher = 'MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':ls_kernels'})
  SET m.usage = ':ls_kernels',
      m.description = 'List loaded :KernelPack groups and available packs',
      m.mode = 'SYSTEM',
      m.systemAction = 'LS_KERNELS'
MERGE (p)-[:CONTAINS]->(m);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':load_kernel'})
  SET m.usage = ':load_kernel <pack>',
      m.description = 'Hot-load a macro pack into the live graph',
      m.mode = 'SYSTEM',
      m.systemAction = 'LOAD_KERNEL'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':load_kernel', pos: 0, name: 'pack', kind: 'string'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);

MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':save_kernel'})
  SET m.usage = ':save_kernel [packName]',
      m.description = 'Serialize active :Macro AST nodes into a reusable .cypher script',
      m.mode = 'SYSTEM',
      m.systemAction = 'SAVE_KERNEL'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':save_kernel', pos: 0, name: 'packName', kind: 'string'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);


MERGE (pack_custom:KernelPack {name: 'custom'})
  ON CREATE SET pack_custom.description = 'Exported custom macro pack';
MERGE (m_0:Macro {verb: ':drop'})
  SET m_0.usage = ':drop <targetId>', m_0.description = 'Drop a carried item onto the current floor', m_0.mode = 'COMMAND', m_0.commandType = 'DROP';
MERGE (pack_custom)-[:CONTAINS]->(m_0);
MERGE (m_0_arg_0:Arg {name: 'targetId', kind: 'item'})
  ON CREATE SET m_0_arg_0.pos = 0;
MERGE (m_0)-[:HAS_ARG {pos: 0}]->(m_0_arg_0);
MERGE (m_1:Macro {verb: ':load'})
  SET m_1.usage = ':load <seed> [rooms]', m_1.description = 'Generate and load a fresh procedural dungeon floor', m_1.mode = 'LOAD_LEVEL';
MERGE (pack_custom)-[:CONTAINS]->(m_1);
MERGE (m_1_arg_0:Arg {name: 'seed', kind: 'string'})
  ON CREATE SET m_1_arg_0.pos = 0;
MERGE (m_1)-[:HAS_ARG {pos: 0}]->(m_1_arg_0);
MERGE (m_1_arg_1:Arg {name: 'rooms', kind: 'number'})
  ON CREATE SET m_1_arg_1.pos = 1;
MERGE (m_1)-[:HAS_ARG {pos: 1}]->(m_1_arg_1);
MERGE (m_2:Macro {verb: ':load_kernel'})
  SET m_2.usage = ':load_kernel <pack>', m_2.description = 'Hot-load a macro pack into the live graph', m_2.mode = 'SYSTEM', m_2.systemAction = 'LOAD_KERNEL';
MERGE (pack_custom)-[:CONTAINS]->(m_2);
MERGE (m_2_arg_0:Arg {name: 'pack', kind: 'string'})
  ON CREATE SET m_2_arg_0.pos = 0;
MERGE (m_2)-[:HAS_ARG {pos: 0}]->(m_2_arg_0);
MERGE (m_3:Macro {verb: ':ls_kernels'})
  SET m_3.usage = ':ls_kernels', m_3.description = 'List loaded :KernelPack groups and available packs', m_3.mode = 'SYSTEM', m_3.systemAction = 'LS_KERNELS';
MERGE (pack_custom)-[:CONTAINS]->(m_3);
MERGE (m_4:Macro {verb: ':move'})
  SET m_4.usage = ':move <targetId>', m_4.description = 'Move active hero to an adjacent zone', m_4.mode = 'COMMAND', m_4.commandType = 'MOVE';
MERGE (pack_custom)-[:CONTAINS]->(m_4);
MERGE (m_4_arg_0:Arg {name: 'targetId', kind: 'zone'})
  ON CREATE SET m_4_arg_0.pos = 0;
MERGE (m_4)-[:HAS_ARG {pos: 0}]->(m_4_arg_0);
MERGE (m_5:Macro {verb: ':obs'})
  SET m_5.usage = ':obs', m_5.description = 'Inspect active hero room, inventory & valid commands', m_5.mode = 'OBSERVE';
MERGE (pack_custom)-[:CONTAINS]->(m_5);
MERGE (m_6:Macro {verb: ':roster'})
  SET m_6.usage = ':roster', m_6.description = 'List all heroes, HP, and current room locations', m_6.mode = 'CYPHER', m_6.cypher = 'MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id';
MERGE (pack_custom)-[:CONTAINS]->(m_6);
MERGE (m_7:Macro {verb: ':save_kernel'})
  SET m_7.usage = ':save_kernel [packName]', m_7.description = 'Serialize active :Macro AST nodes into a reusable .cypher script', m_7.mode = 'SYSTEM', m_7.systemAction = 'SAVE_KERNEL';
MERGE (pack_custom)-[:CONTAINS]->(m_7);
MERGE (m_7_arg_0:Arg {name: 'packName', kind: 'string'})
  ON CREATE SET m_7_arg_0.pos = 0;
MERGE (m_7)-[:HAS_ARG {pos: 0}]->(m_7_arg_0);
MERGE (m_8:Macro {verb: ':solve'})
  SET m_8.usage = ':solve [stop|--cypher|--expand|--step <dur>]', m_8.description = 'Run autonomous co-op swarm solver (supports --cypher, --expand, --step <dur>, stop)', m_8.mode = 'SYSTEM', m_8.systemAction = 'SOLVE_SWARM';
MERGE (pack_custom)-[:CONTAINS]->(m_8);
MERGE (m_9:Macro {verb: ':spawn_hero'})
  SET m_9.usage = ':spawn_hero <heroId> <name> <zoneId>', m_9.description = 'Spawn a new teammate into a target zone', m_9.mode = 'CYPHER', m_9.cypher = 'MATCH (z:Zone {id: $zoneId}) CREATE (h:Hero {id: $heroId, name: $name, role: \'mercenary\', glb: \'skeleton.glb\', hp: 18, maxHp: 18})-[:IN_ZONE {slot: \'north_east\'}]->(z) RETURN h.id AS id, h.name AS name';
MERGE (pack_custom)-[:CONTAINS]->(m_9);
MERGE (m_9_arg_0:Arg {name: 'heroId', kind: 'string'})
  ON CREATE SET m_9_arg_0.pos = 0;
MERGE (m_9)-[:HAS_ARG {pos: 0}]->(m_9_arg_0);
MERGE (m_9_arg_1:Arg {name: 'name', kind: 'string'})
  ON CREATE SET m_9_arg_1.pos = 1;
MERGE (m_9)-[:HAS_ARG {pos: 1}]->(m_9_arg_1);
MERGE (m_9_arg_2:Arg {name: 'zoneId', kind: 'zone'})
  ON CREATE SET m_9_arg_2.pos = 2;
MERGE (m_9)-[:HAS_ARG {pos: 2}]->(m_9_arg_2);
MERGE (m_10:Macro {verb: ':step'})
  SET m_10.usage = ':step [duration]', m_10.description = 'Set or inspect swarm turn step speed (e.g. :step 0.5, :step 200ms)', m_10.mode = 'SYSTEM', m_10.systemAction = 'SET_STEP_DELAY';
MERGE (pack_custom)-[:CONTAINS]->(m_10);
MERGE (m_11:Macro {verb: ':take'})
  SET m_11.usage = ':take <targetId>', m_11.description = 'Pick up an item in the current room', m_11.mode = 'COMMAND', m_11.commandType = 'TAKE';
MERGE (pack_custom)-[:CONTAINS]->(m_11);
MERGE (m_11_arg_0:Arg {name: 'targetId', kind: 'item'})
  ON CREATE SET m_11_arg_0.pos = 0;
MERGE (m_11)-[:HAS_ARG {pos: 0}]->(m_11_arg_0);
MERGE (m_12:Macro {verb: ':test_persist'})
  SET m_12.usage = ':test_persist', m_12.description = 'Test', m_12.mode = 'CYPHER', m_12.cypher = 'RETURN 1';
MERGE (pack_custom)-[:CONTAINS]->(m_12);
MERGE (m_13:Macro {verb: ':trade'})
  SET m_13.usage = ':trade <targetId> <recipientId>', m_13.description = 'Give a carried item to a co-located teammate', m_13.mode = 'COMMAND', m_13.commandType = 'TRADE';
MERGE (pack_custom)-[:CONTAINS]->(m_13);
MERGE (m_13_arg_0:Arg {name: 'targetId', kind: 'item'})
  ON CREATE SET m_13_arg_0.pos = 0;
MERGE (m_13)-[:HAS_ARG {pos: 0}]->(m_13_arg_0);
MERGE (m_13_arg_1:Arg {name: 'recipientId', kind: 'hero'})
  ON CREATE SET m_13_arg_1.pos = 1;
MERGE (m_13)-[:HAS_ARG {pos: 1}]->(m_13_arg_1);
MERGE (m_14:Macro {verb: ':unlock'})
  SET m_14.usage = ':unlock <targetId>', m_14.description = 'Unlock a door to target zone using a carried key', m_14.mode = 'COMMAND', m_14.commandType = 'UNLOCK';
MERGE (pack_custom)-[:CONTAINS]->(m_14);
MERGE (m_14_arg_0:Arg {name: 'targetId', kind: 'zone'})
  ON CREATE SET m_14_arg_0.pos = 0;
MERGE (m_14)-[:HAS_ARG {pos: 0}]->(m_14_arg_0);
MERGE (m_15:Macro {verb: ':unlock_all'})
  SET m_15.usage = ':unlock_all', m_15.description = '[DM] Unlock every door in the current dungeon', m_15.mode = 'CYPHER', m_15.cypher = 'MATCH ()-[c:CONNECTS_TO]->() SET c.locked = false RETURN count(c) AS unlocked';
MERGE (pack_custom)-[:CONTAINS]->(m_15);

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
