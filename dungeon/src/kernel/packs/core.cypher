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
