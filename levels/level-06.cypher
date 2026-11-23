// ==========================================
// Zoo Escape - Level 6: The Divided Enclosures
// Par: 22 moves | Verbs: TRAVERSE, TAKE, UNLOCK, ESCAPE
// ==========================================

MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 6, title: 'Level 6: The Divided Enclosures', subtitle: 'Level 6 · Verified Par 22 moves', parMoves: 22, unlockedVerbs: ['TRAVERSE', 'TAKE', 'UNLOCK', 'ESCAPE']}),
  (n0:Animal {emoji: '🦝', escaped: false, name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
  (n1:Animal {emoji: '🐙', escaped: false, name: 'Inky', species: 'Octopus', trait: 'aquatic'}),
  (n2:Animal {emoji: '🐘', escaped: false, name: 'Ellie', species: 'Elephant', trait: 'heavy'}),
  (n3:Animal {emoji: '🐒', escaped: false, name: 'Milo', species: 'Monkey', trait: 'climber'}),
  (n4:Container {emoji: '🗄️', lockType: 'safe_dial', locked: true, name: 'Wall Safe'}),
  (n5:Item {emoji: '🔑', name: 'East Key', unlocks: 'east_gate'}),
  (n6:Container {emoji: '📦', lockType: 'heavy_grate', locked: true, name: 'Storage Crate'}),
  (n7:Item {emoji: '🪪', name: 'Exit Keycard', unlocks: 'exit_gate'}),
  (n8:Zone {emoji: '🗄️', gx: 2, gy: 3, isExit: false, name: 'Security Sump'}),
  (n9:Zone {emoji: '💧', gx: 2, gy: 7, isExit: false, name: 'Submerged Basin'}),
  (n10:Zone {emoji: '🏢', gx: 5, gy: 5, isExit: false, name: 'West Hub'}),
  (n11:Zone {emoji: '🌴', gx: 12, gy: 3, isExit: false, name: 'Canopy Treetops'}),
  (n12:Zone {emoji: '⚙️', gx: 12, gy: 7, isExit: false, name: 'Machine Yard'}),
  (n13:Zone {emoji: '🏭', gx: 9, gy: 5, isExit: false, name: 'East Hub'}),
  (n14:Zone {emoji: '🏛️', gx: 7, gy: 5, isExit: false, name: 'Grand Nexus'}),
  (n15:Zone {emoji: '🚪', gx: 7, gy: 1, isExit: true, name: 'Perimeter Exit'}),
  (n0)-[:IN_ZONE]->(n8),
  (n1)-[:IN_ZONE]->(n9),
  (n2)-[:IN_ZONE]->(n12),
  (n3)-[:IN_ZONE]->(n11),
  (n4)-[:IN_ZONE]->(n8),
  (n4)-[:CARRIES]->(n5),
  (n6)-[:IN_ZONE]->(n12),
  (n6)-[:CARRIES]->(n7),
  (n8)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n10),
  (n9)-[:CONNECTS_TO {icon: '🕳️', locked: false, trait: 'aquatic'}]->(n10),
  (n11)-[:CONNECTS_TO {icon: '🧗', locked: false, trait: 'climber'}]->(n13),
  (n12)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n13),
  (n10)-[:CONNECTS_TO {icon: '➡️', locked: false}]->(n14),
  (n13)-[:CONNECTS_TO {gateId: 'east_gate', icon: '🚪', lockType: 'east_gate', locked: true}]->(n14),
  (n14)-[:CONNECTS_TO {gateId: 'exit_gate', icon: '🚪', lockType: 'exit_gate', locked: true}]->(n15);
