export const CAMPAIGN_LEVELS = [
  {
    id: 1,
    title: "Level 1: The Touch Tank Heist",
    subtitle: "Inky can swim through pipes; Milo can sneak through unlocked doors.",
    parMoves: 7,
    unlockedVerbs: ["TRAVERSE", "TAKE", "UNLOCK", "ESCAPE"],
    cypherSeed: `
      MATCH (n) DETACH DELETE n;
      CREATE
        (milo:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', trait: 'climber', escaped: false}),
        (inky:Animal {name: 'Inky', species: 'Octopus', emoji: '🐙', trait: 'aquatic', escaped: false}),
        (bob:Guard {name: 'Bob', emoji: '👮'}),
        (key:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),

        (cage:Zone {name: 'Primate Enclosure', emoji: '🌿', gx: 3, gy: 2, isExit: false}),
        (tank:Zone {name: 'Touch Tank', emoji: '💧', gx: 3, gy: 7, isExit: false}),
        (plaza:Zone {name: 'Main Plaza', emoji: '⛲', gx: 9, gy: 5, isExit: false}),
        (exit:Zone {name: 'Service Exit', emoji: '🚪', gx: 13, gy: 5, isExit: true}),

        (milo)-[:IN_ZONE]->(cage),
        (inky)-[:IN_ZONE]->(tank),
        (bob)-[:IN_ZONE]->(plaza),
        (bob)-[:CARRIES]->(key),

        (tank)-[:CONNECTS_TO {icon: '🕳️', trait: 'aquatic', locked: false, animRoute: 'tank_to_plaza'}]->(plaza),
        (cage)-[:CONNECTS_TO {icon: '🚪', gateId: 'north_gate', lockType: 'security_gate', locked: true, animRoute: 'cage_to_plaza'}]->(plaza),
        (plaza)-[:CONNECTS_TO {icon: '🚪', gateId: 'exit_gate', lockType: 'security_gate', locked: true, animRoute: 'plaza_to_exit'}]->(exit);
    `
  },
  {
    id: 2,
    title: "Level 2: Peanuts for a Passport",
    subtitle: "New Verb: TRADE! Inky wants a 🐟 Fish before swimming the security pipe.",
    parMoves: 11,
    unlockedVerbs: ["TRAVERSE", "TAKE", "TRADE", "UNLOCK", "ESCAPE"],
    cypherSeed: `
      MATCH (n) DETACH DELETE n;
      CREATE
        (milo:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', trait: 'climber', escaped: false}),
        (ellie:Animal {name: 'Ellie', species: 'Elephant', emoji: '🐘', trait: 'heavy', escaped: false}),
        (inky:Animal {name: 'Inky', species: 'Octopus', emoji: '🐙', trait: 'aquatic', escaped: false}),
        (bob:Guard {name: 'Bob', emoji: '👮'}),

        (peanuts:Item {name: 'Peanuts', emoji: '🥜'}),
        (fish:Item {name: 'Fresh Fish', emoji: '🐟'}),
        (key:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),

        (cage:Zone {name: 'Primate Enclosure', emoji: '🌿', gx: 3, gy: 2, isExit: false}),
        (tank:Zone {name: 'Touch Tank', emoji: '💧', gx: 3, gy: 7, isExit: false}),
        (plaza:Zone {name: 'Main Plaza', emoji: '⛲', gx: 9, gy: 5, isExit: false}),
        (exit:Zone {name: 'Service Exit', emoji: '🚪', gx: 13, gy: 5, isExit: true}),

        (milo)-[:IN_ZONE]->(cage),
        (ellie)-[:IN_ZONE]->(cage),
        (inky)-[:IN_ZONE]->(tank),
        (bob)-[:IN_ZONE]->(plaza),

        (peanuts)-[:IN_ZONE]->(plaza),
        (ellie)-[:CARRIES]->(fish),
        (ellie)-[:WANTS]->(peanuts),
        (inky)-[:WANTS]->(fish),
        (bob)-[:CARRIES]->(key),

        (cage)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false, animRoute: 'cage_to_plaza'}]->(plaza),
        (plaza)-[:CONNECTS_TO {icon: '🪜', trait: 'climber', locked: false}]->(cage),
        (plaza)-[:CONNECTS_TO {icon: '💧', locked: false}]->(tank),
        (tank)-[:CONNECTS_TO {icon: '🕳️', trait: 'aquatic', locked: false, animRoute: 'tank_to_plaza'}]->(plaza),
        (cage)-[:CONNECTS_TO {icon: '🚪', gateId: 'north_gate', lockType: 'security_gate', locked: true, animRoute: 'cage_to_plaza'}]->(plaza),
        (plaza)-[:CONNECTS_TO {icon: '🚪', gateId: 'exit_gate', lockType: 'security_gate', locked: true, animRoute: 'plaza_to_exit'}]->(exit);
    `
  }
];

export function calculateStars(movesUsed, parMoves) {
  if (movesUsed <= parMoves) return 3;
  if (movesUsed <= parMoves + 3) return 2;
  return 1;
}
