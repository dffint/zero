// ==========================================
// Zoo Escape - Level 2: The Lockbox Infiltration
// Par: 9 moves | Verbs: TRAVERSE, TAKE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 2, title: 'Level 2: The Lockbox Infiltration', subtitle: 'Level 2 · Verified Par 9 moves', parMoves: 9, unlockedVerbs: ['TRAVERSE', 'TAKE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🦝', escaped: false, name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
  (n1:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n2:Container {emoji: '🗄️', lockType: 'safe_dial', locked: true, name: 'Wall Safe'}),
  (n3:Item {emoji: '🪪', name: 'Keycard', unlocks: 'security_gate'}),
  (n4:Zone {emoji: '🏢', gx: 3, gy: 3, isExit: false, name: 'Security Office'}),
  (n5:Zone {emoji: '🌿', gx: 3, gy: 7, isExit: false, name: 'Primate Enclosure'}),
  (n6:Zone {emoji: '🏛️', gx: 8, gy: 5, isExit: false, name: 'Central Hall'}),
  (n7:Zone {emoji: '🚪', gx: 13, gy: 5, isExit: true, name: 'Service Exit'}),
  (n0)-[:IN_ZONE]->(n4),
  (n1)-[:IN_ZONE]->(n5),
  (n2)-[:IN_ZONE]->(n4),
  (n2)-[:CARRIES]->(n3),
  (n4)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n6),
  (n5)-[:CONNECTS_TO {icon: '🧗', locked: false, trait: 'climber'}]->(n6),
  (n6)-[:CONNECTS_TO {gateId: 'exit_gate', icon: '🚪', lockType: 'security_gate', locked: true}]->(n7);
