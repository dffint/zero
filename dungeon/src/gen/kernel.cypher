// kernel.cypher — Bootstrapped into every .rl dungeon database
CREATE (m_move:Macro {
  verb: ':move',
  usage: ':move <zoneId>',
  description: 'Move active hero to an adjacent zone',
  mode: 'COMMAND',
  commandType: 'MOVE'
})
CREATE (a_move_0:Arg {pos: 0, name: 'targetId', kind: 'zone'})
CREATE (m_move)-[:HAS_ARG {pos: 0}]->(a_move_0)

CREATE (m_take:Macro {
  verb: ':take',
  usage: ':take <itemId>',
  description: 'Pick up an item in current room',
  mode: 'COMMAND',
  commandType: 'TAKE'
})
CREATE (a_take_0:Arg {pos: 0, name: 'targetId', kind: 'item'})
CREATE (m_take)-[:HAS_ARG {pos: 0}]->(a_take_0)

CREATE (m_drop:Macro {
  verb: ':drop',
  usage: ':drop <itemId>',
  description: 'Drop a carried item onto current floor',
  mode: 'COMMAND',
  commandType: 'DROP'
})
CREATE (a_drop_0:Arg {pos: 0, name: 'targetId', kind: 'item'})
CREATE (m_drop)-[:HAS_ARG {pos: 0}]->(a_drop_0)

CREATE (m_trade:Macro {
  verb: ':trade',
  usage: ':trade <itemId> <recipientId>',
  description: 'Give carried item to co-located teammate',
  mode: 'COMMAND',
  commandType: 'TRADE'
})
CREATE (a_trade_0:Arg {pos: 0, name: 'targetId', kind: 'item'})
CREATE (a_trade_1:Arg {pos: 1, name: 'recipientId', kind: 'hero'})
CREATE (m_trade)-[:HAS_ARG {pos: 0}]->(a_trade_0)
CREATE (m_trade)-[:HAS_ARG {pos: 1}]->(a_trade_1)

CREATE (m_unlock:Macro {
  verb: ':unlock',
  usage: ':unlock <zoneId>',
  description: 'Unlock door to target zone using a carried key',
  mode: 'COMMAND',
  commandType: 'UNLOCK'
})
CREATE (a_unlock_0:Arg {pos: 0, name: 'targetId', kind: 'zone'})
CREATE (m_unlock)-[:HAS_ARG {pos: 0}]->(a_unlock_0)

CREATE (m_roster:Macro {
  verb: ':roster',
  usage: ':roster',
  description: 'List all heroes and their current rooms',
  mode: 'CYPHER',
  cypher: 'MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id'
})

CREATE (m_unlock_all:Macro {
  verb: ':unlock_all',
  usage: ':unlock_all',
  description: '[DM] Unlock every door in the dungeon',
  mode: 'CYPHER',
  cypher: 'MATCH ()-[c:CONNECTS_TO]->() SET c.locked = false RETURN count(c) AS unlocked'
})
