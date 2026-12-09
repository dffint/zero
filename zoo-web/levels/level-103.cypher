// ==========================================
// Zoo Escape - Level 103: Procedural Tier 5.7 Facility
// Difficulty: 5.5/10.0 | Par: 17 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 103, title: 'Procedural Tier 5.7 Facility', parMoves: 17}),
  (z0:Zone {name: 'Main Plaza', emoji: '⛲', isExit: false}),
  (z1:Zone {name: 'Maintenance Shed', emoji: '🔧', isExit: false}),
  (z2:Zone {name: 'Milo Enclosure', emoji: '🌿', isExit: false}),
  (z3:Zone {name: 'Rooftop Terrace', emoji: '🌿', isExit: false}),
  (z4:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (z5:Zone {name: 'Touch Tank', emoji: '💧', isExit: false}),
  (a0:Animal {name: 'Bandit', emoji: '🦝', species: 'Raccoon', trait: 'lockpick', escaped: false}),
  (a1:Animal {name: 'Inky', emoji: '🐙', species: 'Octopus', trait: 'aquatic', escaped: false}),
  (a2:Animal {name: 'Milo', emoji: '🐒', species: 'Monkey', trait: 'climber', escaped: false}),
  (i0:Item {name: 'Exit Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (i1:Item {name: 'Security Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (c0:Container {name: 'Safe_1', emoji: '🗄️', lockType: 'safe_dial', locked: true}),
  (a0)-[:IN_ZONE]->(z1),
  (a1)-[:IN_ZONE]->(z5),
  (a2)-[:IN_ZONE]->(z2),
  (i0)-[:IN_ZONE]->(z1),
  (c0)-[:IN_ZONE]->(z5),
  (c0)-[:CARRIES]->(i1),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'security_gate', trait: ''}]->(z2),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z3),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'exit_gate', trait: ''}]->(z4),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z5),
  (z1)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z3);
