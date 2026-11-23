// ==========================================
// Zoo Escape - Level 4: The Token Vending Machine
// Par: 16 moves | Verbs: TRAVERSE, TAKE, TRADE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 4, title: 'Level 4: The Token Vending Machine', subtitle: 'Level 4 · Verified Par 16 moves', parMoves: 16, unlockedVerbs: ['TRAVERSE', 'TAKE', 'TRADE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🦝', escaped: false, name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
  (n1:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n2:Animal {emoji: '🐘', escaped: false, name: 'Ellie', species: 'Elephant', trait: 'heavy'}),
  (n3:Container {emoji: '🗄️', lockType: 'safe_dial', locked: true, name: 'Wall Safe'}),
  (n4:Item {emoji: '🪙', name: 'Token', unlocks: 'coin_slot'}),
  (n5:Container {emoji: '🎰', lockType: 'coin_slot', locked: true, name: 'Vending Machine'}),
  (n6:Item {emoji: '🥜', name: 'Peanuts', unlocks: 'none'}),
  (n7:Item {emoji: '🪪', name: 'Keycard', unlocks: 'exit_gate'}),
  (n8:Zone {emoji: '🏢', gx: 2, gy: 3, isExit: false, name: 'Security Office'}),
  (n9:Zone {emoji: '⛲', gx: 7, gy: 5, isExit: false, name: 'Vending Plaza'}),
  (n10:Zone {emoji: '🌾', gx: 2, gy: 7, isExit: false, name: 'Elephant Habitat'}),
  (n11:Zone {emoji: '🚪', gx: 12, gy: 5, isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n8),
  (n1)-[:IN_ZONE]->(n9),
  (n2)-[:IN_ZONE]->(n10),
  (n3)-[:IN_ZONE]->(n8),
  (n3)-[:CARRIES]->(n4),
  (n5)-[:IN_ZONE]->(n9),
  (n5)-[:CARRIES]->(n6),
  (n2)-[:CARRIES]->(n7),
  (n2)-[:WANTS]->(n6),
  (n8)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n9),
  (n9)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n10),
  (n10)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n9),
  (n9)-[:CONNECTS_TO {gateId: 'exit_gate', icon: '🚪', lockType: 'exit_gate', locked: true}]->(n11);
