// ==========================================
// Zoo Escape - Level 7: The Grand Zoo Breakout
// Par: 21 moves | Verbs: TRAVERSE, TAKE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 7, title: 'Level 7: The Grand Zoo Breakout', subtitle: 'Level 7 · Verified Par 21 moves', parMoves: 21, unlockedVerbs: ['TRAVERSE', 'TAKE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n1:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n2:Animal {emoji: '🦝', escaped: false, name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
  (n3:Animal {emoji: '🐘', escaped: false, name: 'Ellie', species: 'Elephant', trait: 'heavy'}),
  (n4:Container {emoji: '🗄️', lockType: 'safe_dial', locked: true, name: 'High-Security Safe'}),
  (n5:Item {emoji: '🪪', name: 'Master Keycard', unlocks: 'main_gate'}),
  (n6:Zone {emoji: '🌴', gx: 2, gy: 2, isExit: false, name: 'Primate Aviary'}),
  (n7:Zone {emoji: '🖥️', gx: 6, gy: 2, isExit: false, name: 'Surveillance Booth'}),
  (n8:Zone {emoji: '💧', gx: 2, gy: 8, isExit: false, name: 'Flooded Tunnel'}),
  (n9:Zone {emoji: '⛲', gx: 6, gy: 5, isExit: false, name: 'Central Plaza'}),
  (n10:Zone {emoji: '🏦', gx: 2, gy: 5, isExit: false, name: 'Heavy Vault'}),
  (n11:Zone {emoji: '🏰', gx: 10, gy: 5, isExit: false, name: 'Gatehouse'}),
  (n12:Zone {emoji: '🚪', gx: 14, gy: 5, isExit: true, name: 'Main Gate'}),
  (n0)-[:IN_ZONE]->(n8),
  (n1)-[:IN_ZONE]->(n6),
  (n2)-[:IN_ZONE]->(n9),
  (n3)-[:IN_ZONE]->(n9),
  (n4)-[:IN_ZONE]->(n10),
  (n4)-[:CARRIES]->(n5),
  (n6)-[:CONNECTS_TO {icon: '🧗', locked: false, trait: 'climber'}]->(n7),
  (n7)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n9),
  (n8)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n9),
  (n9)-[:CONNECTS_TO {icon: '💥', lockType: 'heavy_grate', locked: true}]->(n10),
  (n9)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n11),
  (n11)-[:CONNECTS_TO {gateId: 'main_gate', icon: '🚪', lockType: 'main_gate', locked: true}]->(n12);
