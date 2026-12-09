// ==========================================
// Zoo Escape - Level 102: Procedural Tier 6.8 Facility
// Difficulty: 6.8/10.0 | Par: 22 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 102, title: 'Procedural Tier 6.8 Facility', parMoves: 22}),
  (z0:Zone {name: 'Main Plaza', emoji: '⛲', isExit: false}),
  (z1:Zone {name: 'Maintenance Shed', emoji: '🔧', isExit: false}),
  (z2:Zone {name: 'Milo Enclosure', emoji: '🌿', isExit: false}),
  (z3:Zone {name: 'Rooftop Terrace', emoji: '🌿', isExit: false}),
  (z4:Zone {name: 'Savanna Yard', emoji: '🌾', isExit: false}),
  (z5:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (z6:Zone {name: 'Touch Tank', emoji: '💧', isExit: false}),
  (a0:Animal {name: 'Bandit', emoji: '🦝', species: 'Raccoon', trait: 'lockpick', escaped: false}),
  (a1:Animal {name: 'Ellie', emoji: '🐘', species: 'Elephant', trait: 'heavy', escaped: false}),
  (a2:Animal {name: 'Inky', emoji: '🐙', species: 'Octopus', trait: 'aquatic', escaped: false}),
  (a3:Animal {name: 'Milo', emoji: '🐒', species: 'Monkey', trait: 'climber', escaped: false}),
  (i0:Item {name: 'Apple', emoji: '🍎', unlocks: ''}),
  (i1:Item {name: 'Exit Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (i2:Item {name: 'Key_Barter_2', emoji: '🔑', unlocks: 'barter_gate_2'}),
  (a0)-[:IN_ZONE]->(z1),
  (a0)-[:CARRIES]->(i2),
  (a0)-[:WANTS]->(i0),
  (a1)-[:IN_ZONE]->(z4),
  (a2)-[:IN_ZONE]->(z6),
  (a3)-[:IN_ZONE]->(z2),
  (i0)-[:IN_ZONE]->(z4),
  (i1)-[:IN_ZONE]->(z4),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z2),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z3),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z4),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'exit_gate', trait: ''}]->(z5),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'barter_gate_2', trait: ''}]->(z6),
  (z1)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z3);
