MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 9, title: 'Level 09: Procedural Outpost', parMoves: 9}),
  (bandit:Animal {name: 'Bandit', species: 'Raccoon', trait: 'lockpick', escaped: false, emoji: '🦝'}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (locker:Container {name: 'Metal Locker', lockType: 'padlock', locked: true, emoji: '🗄️'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (storage:Zone {name: 'Storage Room', isExit: false, emoji: '📦'}),
  (enclosure:Zone {name: 'Primate Enclosure', isExit: false, emoji: '🌿'}),
  (hall:Zone {name: 'Central Hall', isExit: false, emoji: '🏛️'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (bandit)-[:IN_ZONE]->(storage),
  (milo)-[:IN_ZONE]->(enclosure),
  (locker)-[:IN_ZONE]->(storage),
  (locker)-[:CARRIES]->(keycard),
  (storage)-[:CONNECTS_TO {locked: false}]->(hall),
  (enclosure)-[:CONNECTS_TO {locked: false, trait: 'climber'}]->(hall),
  (hall)-[:CONNECTS_TO {locked: true, lockType: 'exit_gate'}]->(exit);
