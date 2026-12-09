// ==========================================
// Zoo Escape - Level 101: Procedural Tier 5.1 Facility
// Difficulty: 5.1/10.0 | Par: 16 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 101, title: 'Procedural Tier 5.1 Facility', parMoves: 16}),
  (z0:Zone {name: 'Main Plaza', emoji: '⛲', isExit: false}),
  (z1:Zone {name: 'Maintenance Shed', emoji: '🔧', isExit: false}),
  (z2:Zone {name: 'Milo Enclosure', emoji: '🌿', isExit: false}),
  (z3:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (z4:Zone {name: 'Touch Tank', emoji: '💧', isExit: false}),
  (a0:Animal {name: 'Bandit', emoji: '🦝', species: 'Raccoon', trait: 'lockpick', escaped: false}),
  (a1:Animal {name: 'Inky', emoji: '🐙', species: 'Octopus', trait: 'aquatic', escaped: false}),
  (a2:Animal {name: 'Milo', emoji: '🐒', species: 'Monkey', trait: 'climber', escaped: false}),
  (i0:Item {name: 'Apple', emoji: '🍎', unlocks: ''}),
  (i1:Item {name: 'Exit Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (i2:Item {name: 'Key_Barter_2', emoji: '🔑', unlocks: 'barter_gate_2'}),
  (a0)-[:IN_ZONE]->(z1),
  (a0)-[:CARRIES]->(i2),
  (a0)-[:WANTS]->(i0),
  (a1)-[:IN_ZONE]->(z4),
  (a2)-[:IN_ZONE]->(z2),
  (i0)-[:IN_ZONE]->(z2),
  (i1)-[:IN_ZONE]->(z1),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z1),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z2),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'exit_gate', trait: ''}]->(z3),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'barter_gate_2', trait: ''}]->(z4);
