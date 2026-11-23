// ==========================================
// Zoo Escape - Level 1: The Touch Tank Heist
// Par: 9 moves | Verbs: TRAVERSE, TAKE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 1, title: 'Level 1: The Touch Tank Heist', subtitle: 'Level 1 · Verified Par 9 moves', parMoves: 9, unlockedVerbs: ['TRAVERSE', 'TAKE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n1:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n2:Item {emoji: '🪪', name: 'Keycard', unlocks: 'security_gate'}),
  (n3:Zone {emoji: '🌿', gx: 3, gy: 2, isExit: false, name: 'Primate Enclosure'}),
  (n4:Zone {emoji: '💧', gx: 3, gy: 7, isExit: false, name: 'Touch Tank'}),
  (n5:Zone {emoji: '⛲', gx: 9, gy: 5, isExit: false, name: 'Main Plaza'}),
  (n6:Zone {emoji: '🚪', gx: 13, gy: 5, isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n3),
  (n1)-[:IN_ZONE]->(n4),
  (n2)-[:IN_ZONE]->(n5),
  (n4)-[:CONNECTS_TO {animRoute: 'tank_to_plaza', icon: '🕳️', locked: false, trait: 'aquatic'}]->(n5),
  (n3)-[:CONNECTS_TO {animRoute: 'cage_to_plaza', gateId: 'north_gate', icon: '🚪', lockType: 'security_gate', locked: true}]->(n5),
  (n5)-[:CONNECTS_TO {animRoute: 'plaza_to_exit', gateId: 'exit_gate', icon: '🚪', lockType: 'security_gate', locked: true}]->(n6);
