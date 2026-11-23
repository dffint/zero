// ==========================================
// Zoo Escape - Level 3: Food Court Barter
// Par: 12 moves | Verbs: TRAVERSE, TAKE, TRADE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 3, title: 'Level 3: Food Court Barter', subtitle: 'Level 3 · Verified Par 12 moves', parMoves: 12, unlockedVerbs: ['TRAVERSE', 'TAKE', 'TRADE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🦝', escaped: false, name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
  (n1:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n2:Animal {emoji: '🐧', escaped: false, name: 'Waddles', species: 'Penguin', trait: 'swimmer'}),
  (n3:Container {emoji: '🧊', lockType: 'padlock', locked: true, name: 'Padlocked Fridge'}),
  (n4:Item {emoji: '🐟', name: 'Fish', unlocks: 'none'}),
  (n5:Item {emoji: '🪪', name: 'Keycard', unlocks: 'exit_gate'}),
  (n6:Zone {emoji: '🍳', gx: 2, gy: 3, isExit: false, name: 'Kitchen'}),
  (n7:Zone {emoji: '💧', gx: 2, gy: 7, isExit: false, name: 'Touch Tank'}),
  (n8:Zone {emoji: '🍔', gx: 7, gy: 5, isExit: false, name: 'Food Court'}),
  (n9:Zone {emoji: '🚪', gx: 12, gy: 5, isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n6),
  (n1)-[:IN_ZONE]->(n7),
  (n2)-[:IN_ZONE]->(n8),
  (n3)-[:IN_ZONE]->(n6),
  (n3)-[:CARRIES]->(n4),
  (n2)-[:CARRIES]->(n5),
  (n2)-[:WANTS]->(n4),
  (n6)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n8),
  (n7)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n8),
  (n8)-[:CONNECTS_TO {gateId: 'exit_gate', icon: '🚪', lockType: 'exit_gate', locked: true}]->(n9);
