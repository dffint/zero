// ==========================================
// Zoo Escape - Level 14: Dual Valve Syndicate
// Par: 18 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 14, title: 'Level 14: Dual Valve Syndicate', parMoves: 18}),
  (n0:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', trait: 'climber', escaped: false}),
  (n1:Animal {name: 'Inky', species: 'Octopus', emoji: '🐙', trait: 'aquatic', escaped: false}),
  (n2:Animal {name: 'Ellie', species: 'Elephant', emoji: '🐘', trait: 'heavy', escaped: false}),
  (n4:Item {name: 'Wrench', emoji: '🔧', unlocks: 'pipe_valve'}),
  (n5:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (n6:Item {name: 'Peanuts', emoji: '🥜'}),
  (n7:Item {name: 'Fish', emoji: '🐟'}),
  (n8:Zone {name: 'Jungle Canopy', emoji: '🌿', isExit: false}),
  (n9:Zone {name: 'Maintenance Plaza', emoji: '⚙️', isExit: false}),
  (n10:Zone {name: 'Water Reservoir', emoji: '🌊', isExit: false}),
  (n11:Zone {name: 'Security Office', emoji: '🖥️', isExit: false}),
  (n12:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (n0)-[:IN_ZONE]->(n8),
  (n1)-[:IN_ZONE]->(n9),
  (n2)-[:IN_ZONE]->(n9),
  (n7)-[:IN_ZONE]->(n11),
  (n6)-[:IN_ZONE]->(n8),
  (n2)-[:CARRIES]->(n4),
  (n5)-[:IN_ZONE]->(n10),
  (n2)-[:WANTS]->(n6),
  (n1)-[:WANTS]->(n7),
  (n8)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false}]->(n9),
  (n9)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false}]->(n8),
  (n9)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n11),
  (n11)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n9),
  (n9)-[:CONNECTS_TO {icon: '🚰', lockType: 'pipe_valve', locked: true}]->(n10),
  (n10)-[:CONNECTS_TO {icon: '🕳️', trait: 'aquatic', locked: false}]->(n9),
  (n9)-[:CONNECTS_TO {icon: '🚪', lockType: 'security_gate', locked: true}]->(n12);
