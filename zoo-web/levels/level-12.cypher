// ==========================================
// Zoo Escape - Level 12: Food Court Surprise
// Par: 6 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 12, title: 'Level 12: Food Court Surprise', parMoves: 6}),
  (n0:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n1:Zone {biome: 'grass', emoji: '🌿', isExit: false, name: 'Primate Pen'}),
  (n2:Zone {emoji: '🍔', gx: 9, gy: 5, isExit: false, name: 'Food Court'}),
  (n3:Animal {emoji: '🦝', name: 'Bandit', trait: 'lockpick'}),
  (n4:Zone {emoji: '⛲', gx: 9, gy: 5, isExit: false, name: 'Main Plaza'}),
  (n5:Zone {emoji: '🏜️', gx: 9, gy: 5, isExit: false, name: 'Savannah'}),
  (n6:Animal {emoji: '🐘', name: 'Ellie', trait: 'heavy'}),
  (n8:Item {emoji: '🪪', name: 'Keycard', unlocks: 'security_gate'}),
  (n9:Zone {emoji: '🚪', isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n4),
  (n0)-[:CARRIES]->(n8),
  (n1)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n4),
  (n2)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n4),
  (n3)-[:IN_ZONE]->(n2),
  (n4)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n9),
  (n5)-[:CONNECTS_TO {icon: '🔒', lockType: 'security_gate', locked: true}]->(n2),
  (n6)-[:IN_ZONE]->(n5);
