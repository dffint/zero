MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 1, title: 'The Touch Tank Heist', parMoves: 9}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (inky:Animal {name: 'Inky', species: 'Octopus', trait: 'aquatic', escaped: false, emoji: '🐙'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (enclosure:Zone {name: 'Primate Enclosure', isExit: false, emoji: '🌿'}),
  (tank:Zone {name: 'Touch Tank', isExit: false, emoji: '💧'}),
  (plaza:Zone {name: 'Main Plaza', isExit: false, emoji: '⛲'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (milo)-[:IN_ZONE]->(enclosure),
  (inky)-[:IN_ZONE]->(tank),
  (keycard)-[:IN_ZONE]->(plaza),
  (tank)-[:CONNECTS_TO {locked: false, trait: 'aquatic'}]->(plaza),
  (enclosure)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(plaza),
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(exit);