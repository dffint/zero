// ==========================================
// Zoo Escape - Level 100: Procedural Tier 3.5 Facility
// Difficulty: 3.5/10.0 | Par: 10 moves
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 100, title: 'Procedural Tier 3.5 Facility', parMoves: 10}),
  (z0:Zone {name: 'Main Plaza', emoji: '⛲', isExit: false}),
  (z1:Zone {name: 'Milo Enclosure', emoji: '🌿', isExit: false}),
  (z2:Zone {name: 'Service Exit', emoji: '🚪', isExit: true}),
  (z3:Zone {name: 'Touch Tank', emoji: '💧', isExit: false}),
  (a0:Animal {name: 'Inky', emoji: '🐙', species: 'Octopus', trait: 'aquatic', escaped: false}),
  (a1:Animal {name: 'Milo', emoji: '🐒', species: 'Monkey', trait: 'climber', escaped: false}),
  (i0:Item {name: 'Exit Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (i1:Item {name: 'pipe_valve Key', emoji: '🔑', unlocks: 'pipe_valve'}),
  (a0)-[:IN_ZONE]->(z3),
  (a1)-[:IN_ZONE]->(z1),
  (i0)-[:IN_ZONE]->(z3),
  (i1)-[:IN_ZONE]->(z0),
  (z0)-[:CONNECTS_TO {icon: '🚶', locked: false, lockType: '', trait: ''}]->(z1),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'exit_gate', trait: ''}]->(z2),
  (z0)-[:CONNECTS_TO {icon: '🚪', locked: true, lockType: 'pipe_valve', trait: ''}]->(z3);
