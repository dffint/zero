MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':nearby'})
  SET m.usage = ':nearby <heroId>',
      m.description = 'List all entities and heroes in the same zone as the specified hero',
      m.mode = 'CYPHER',
      m.cypher = 'MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone) MATCH (other)-[:IN_ZONE]->(z) WHERE other <> h RETURN other.id AS id, other.name AS name, labels(other)[0] AS type'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':nearby', pos: 0, name: 'heroId', kind: 'hero'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);


