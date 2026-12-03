// ==========================================
// Zoo Escape - Level 13: Four-Way Barter Heist
// Par: 20 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 13, title: 'Level 13: Four-Way Barter Heist', parMoves: 20}),
  (n0:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', trait: 'climber', escaped: false}),
  (n1:Animal {name: 'Inky', species: 'Octopus', emoji: '🐙', trait: 'aquatic', escaped: false}),
  (n2:Animal {name: 'Zazu', species: 'Parrot', emoji: '🦜', trait: 'standard', escaped: false}),
  (n3:Animal {name: 'Brutus', species: 'Bear', emoji: '🐻', trait: 'heavy', escaped: false}),
  (n4:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (n5:Item {name: 'Peanuts', emoji: '🥜'}),
  (n6:Item {name: 'Fish', emoji: '🐟'}),
  (n7:Item {name: 'Banana', emoji: '🍌'}),
  (n8:Zone {name: 'Arctic Ice', emoji: '❄️', isExit: false}),
  (n9:Zone {name: 'Jungle Canopy', emoji: '🌿', isExit: false}),
  (n10:Zone {name: 'Desert Oasis', emoji: '🏜️', isExit: false}),
  (n11:Zone {name: 'Main Plaza', emoji: '⛲', isExit: false}),
  (n12:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (n0)-[:IN_ZONE]->(n9),
  (n1)-[:IN_ZONE]->(n11),
  (n2)-[:IN_ZONE]->(n10),
  (n3)-[:IN_ZONE]->(n11),
  (n7)-[:IN_ZONE]->(n9),
  (n4)-[:IN_ZONE]->(n8),
  (n3)-[:CARRIES]->(n5),
  (n2)-[:CARRIES]->(n6),
  (n3)-[:WANTS]->(n7),
  (n2)-[:WANTS]->(n5),
  (n1)-[:WANTS]->(n6),
  (n9)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false}]->(n11),
  (n11)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false}]->(n9),
  (n10)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n11),
  (n11)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n10),
  (n8)-[:CONNECTS_TO {icon: '🕳️', trait: 'aquatic', locked: false}]->(n11),
  (n11)-[:CONNECTS_TO {icon: '🕳️', trait: 'aquatic', locked: false}]->(n8),
  (n11)-[:CONNECTS_TO {icon: '🚪', lockType: 'security_gate', locked: true}]->(n12);
