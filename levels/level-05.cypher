// ==========================================
// Zoo Escape - Level 5: Dual Valve Syndicate
// Par: 12 moves | Verbs: TRAVERSE, TAKE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 5, title: 'Level 5: Dual Valve Syndicate', subtitle: 'Level 5 · Verified Par 12 moves', parMoves: 12, unlockedVerbs: ['TRAVERSE', 'TAKE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n1:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n2:Animal {emoji: '🐘', escaped: false, name: 'Ellie', species: 'Elephant', trait: 'heavy'}),
  (n3:Item {emoji: '🪪', name: 'Keycard', unlocks: 'exit_gate'}),
  (n4:Zone {emoji: '🌴', gx: 2, gy: 3, isExit: false, name: 'Jungle Canopy'}),
  (n5:Zone {emoji: '⛲', gx: 7, gy: 5, isExit: false, name: 'Maintenance Plaza'}),
  (n6:Zone {emoji: '💧', gx: 2, gy: 7, isExit: false, name: 'Water Reservoir'}),
  (n7:Zone {emoji: '🚪', gx: 12, gy: 5, isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n5),
  (n1)-[:IN_ZONE]->(n4),
  (n2)-[:IN_ZONE]->(n5),
  (n3)-[:IN_ZONE]->(n6),
  (n4)-[:CONNECTS_TO {icon: '🧗', locked: false, trait: 'climber'}]->(n5),
  (n5)-[:CONNECTS_TO {icon: '🔒', lockType: 'pipe_valve', locked: true, trait: 'aquatic'}]->(n6),
  (n6)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n5),
  (n5)-[:CONNECTS_TO {gateId: 'exit_gate', icon: '🚪', lockType: 'exit_gate', locked: true}]->(n7);
