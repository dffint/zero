MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 8, title: 'Operation Water Reservoir', parMoves: 12}),
  (ellie:Animal {name: 'Ellie', species: 'Elephant', trait: 'heavy', escaped: false, emoji: '🐘'}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (inky:Animal {name: 'Inky', species: 'Octopus', trait: 'aquatic', escaped: false, emoji: '🐙'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (canopy:Zone {name: 'Jungle Canopy', isExit: false, emoji: '🌴'}),
  (plaza:Zone {name: 'Maintenance Plaza', isExit: false, emoji: '🔧'}),
  (reservoir:Zone {name: 'Water Reservoir', isExit: false, emoji: '💧'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (ellie)-[:IN_ZONE]->(plaza),
  (milo)-[:IN_ZONE]->(canopy),
  (inky)-[:IN_ZONE]->(plaza),
  (keycard)-[:IN_ZONE]->(reservoir),
  (canopy)-[:CONNECTS_TO {locked: false, trait: 'climber'}]->(plaza),
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'pipe_valve'}]->(reservoir),
  (reservoir)-[:CONNECTS_TO {locked: false, trait: 'aquatic'}]->(plaza),
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'exit_gate'}]->(exit);