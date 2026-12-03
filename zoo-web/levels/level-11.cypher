// ==========================================
// Zoo Escape - Level 11: Peanuts for a Passport
// Par: 11 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 11, title: 'Level 11: Peanuts for a Passport', parMoves: 11}),
  (n0:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n1:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n2:Item {emoji: '🥜', name: 'Peanuts'}),
  (n3:Item {emoji: '🪪', name: 'Keycard', unlocks: 'security_gate'}),
  (n4:Zone {emoji: '🌿', gx: 3, gy: 2, isExit: false, name: 'Primate Enclosure'}),
  (n5:Zone {emoji: '💧', gx: 3, gy: 7, isExit: false, name: 'Touch Tank'}),
  (n6:Zone {emoji: '⛲', gx: 9, gy: 5, isExit: false, name: 'Main Plaza'}),
  (n7:Zone {emoji: '🚪', gx: 13, gy: 5, isExit: true, name: 'Service Exit'}),
  (n8:Item {emoji: '🐟', name: 'Fish'}),
  (n9:Animal {emoji: '🐘', escaped: false, name: 'Ellie', trait: 'heavy'}),
  (n10:Zone {emoji: '🏜️', gx: 9, gy: 5, isExit: false, name: 'Savannah'}),
  (n11:Zone {emoji: '❄️', gx: 9, gy: 5, isExit: false, name: 'Arctic Pool'}),
  (n12:Animal {emoji: '🐧', escaped: false, name: 'Waddles', trait: 'aquatic'}),
  (n13:Zone {emoji: '🍔', gx: 9, gy: 5, isExit: false, name: 'Food Court'}),
  (n0)-[:IN_ZONE]->(n4),
  (n1)-[:IN_ZONE]->(n5),
  (n1)-[:WANTS]->(n8),
  (n2)-[:IN_ZONE]->(n13),
  (n3)-[:IN_ZONE]->(n6),
  (n4)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n10),
  (n5)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n6),
  (n6)-[:CONNECTS_TO {animRoute: 'plaza_to_exit', gateId: 'exit_gate', icon: '🚪', lockType: 'security_gate', locked: true}]->(n7),
  (n9)-[:IN_ZONE]->(n10),
  (n9)-[:WANTS]->(n2),
  (n10)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n13),
  (n10)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n6),
  (n11)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n5),
  (n12)-[:IN_ZONE]->(n11),
  (n12)-[:CARRIES]->(n8);