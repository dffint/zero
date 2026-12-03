"""Curated few-shot examples for direct Cypher generation."""

# Few-shot Level 1: Simple keycard & aquatic traversal (Spec format)
FEW_SHOT_LEVEL_1_PROMPT = """Inky (Octopus) starts in Touch Tank.
Milo (Monkey) starts in Primate Enclosure.
Keycard is in Main Plaza (unlocks: security_gate).
Service Exit is the exit zone.
Touch Tank connects to Main Plaza (aquatic only).
Primate Enclosure connects to Main Plaza (locked: security_gate).
Main Plaza connects to Service Exit (locked: security_gate)."""

FEW_SHOT_LEVEL_1_CYPHER = """MATCH (n) DETACH DELETE n;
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
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(exit);"""


# Few-shot Level 2: Lockpick container safe
FEW_SHOT_LEVEL_2_PROMPT = """Bandit (Raccoon) starts in Security Office.
Milo (Monkey) starts in Primate Enclosure.
Wall Safe is in Security Office (locked: safe_dial).
Keycard is inside Wall Safe (unlocks: security_gate).
Service Exit is the exit zone.
Security Office connects to Central Hall.
Primate Enclosure connects to Central Hall (climber only).
Central Hall connects to Service Exit (locked: security_gate)."""

FEW_SHOT_LEVEL_2_CYPHER = """MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 2, title: 'The Lockbox Infiltration', parMoves: 9}),
  (bandit:Animal {name: 'Bandit', species: 'Raccoon', trait: 'lockpick', escaped: false, emoji: '🦝'}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (safe:Container {name: 'Wall Safe', lockType: 'safe_dial', locked: true, emoji: '🗄️'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (office:Zone {name: 'Security Office', isExit: false, emoji: '🏢'}),
  (enclosure:Zone {name: 'Primate Enclosure', isExit: false, emoji: '🌿'}),
  (hall:Zone {name: 'Central Hall', isExit: false, emoji: '🏛️'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (bandit)-[:IN_ZONE]->(office),
  (milo)-[:IN_ZONE]->(enclosure),
  (safe)-[:IN_ZONE]->(office),
  (safe)-[:CARRIES]->(keycard),
  (office)-[:CONNECTS_TO {locked: false}]->(hall),
  (enclosure)-[:CONNECTS_TO {locked: false, trait: 'climber'}]->(hall),
  (hall)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(exit);"""


# Few-shot Level 3: Barter / desire trading
FEW_SHOT_LEVEL_3_PROMPT = """Bandit (Raccoon) starts in Kitchen.
Inky (Octopus) starts in Touch Tank.
Waddles (Penguin) starts in Food Court. Wants: Fish.
Padlocked Fridge is in Kitchen (locked: padlock).
Fish is inside Padlocked Fridge.
Keycard is carried by Waddles (unlocks: exit_gate).
Service Exit is the exit zone.
Kitchen connects to Food Court.
Touch Tank connects to Food Court (aquatic only).
Food Court connects to Service Exit (locked: exit_gate)."""

FEW_SHOT_LEVEL_3_CYPHER = """MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 3, title: 'Food Court Barter', parMoves: 12}),
  (bandit:Animal {name: 'Bandit', species: 'Raccoon', trait: 'lockpick', escaped: false, emoji: '🦝'}),
  (inky:Animal {name: 'Inky', species: 'Octopus', trait: 'aquatic', escaped: false, emoji: '🐙'}),
  (waddles:Animal {name: 'Waddles', species: 'Penguin', trait: 'swimmer', escaped: false, emoji: '🐧'}),
  (fridge:Container {name: 'Padlocked Fridge', lockType: 'padlock', locked: true, emoji: '🧊'}),
  (fish:Item {name: 'Fish', emoji: '🐟', unlocks: 'none'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'exit_gate'}),
  (kitchen:Zone {name: 'Kitchen', isExit: false, emoji: '🍳'}),
  (tank:Zone {name: 'Touch Tank', isExit: false, emoji: '💧'}),
  (foodcourt:Zone {name: 'Food Court', isExit: false, emoji: '🍔'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (bandit)-[:IN_ZONE]->(kitchen),
  (inky)-[:IN_ZONE]->(tank),
  (waddles)-[:IN_ZONE]->(foodcourt),
  (fridge)-[:IN_ZONE]->(kitchen),
  (fridge)-[:CARRIES]->(fish),
  (waddles)-[:CARRIES]->(keycard),
  (waddles)-[:WANTS]->(fish),
  (kitchen)-[:CONNECTS_TO {locked: false}]->(foodcourt),
  (tank)-[:CONNECTS_TO {locked: false, trait: 'aquatic'}]->(foodcourt),
  (foodcourt)-[:CONNECTS_TO {locked: true, lockType: 'exit_gate'}]->(exit);"""


# Few-shot Macro: High-level constraint prompt for procedural generation
FEW_SHOT_MACRO_PROMPT = """Create a zoo escape level with:
- 4 rooms (one is Service Exit)
- 2 animals: Monkey, Octopus
- 1 locked gate
- 1 trait-restricted passage"""

FEW_SHOT_MACRO_CYPHER = """MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 1, title: 'Touch Tank Outpost', parMoves: 5}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (inky:Animal {name: 'Inky', species: 'Octopus', trait: 'aquatic', escaped: false, emoji: '🐙'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (canopy:Zone {name: 'Jungle Canopy', isExit: false, emoji: '🌿'}),
  (tank:Zone {name: 'Touch Tank', isExit: false, emoji: '💧'}),
  (plaza:Zone {name: 'Main Plaza', isExit: false, emoji: '⛲'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (milo)-[:IN_ZONE]->(canopy),
  (inky)-[:IN_ZONE]->(tank),
  (keycard)-[:IN_ZONE]->(plaza),
  (canopy)-[:CONNECTS_TO {locked: false, trait: 'climber'}]->(plaza),
  (tank)-[:CONNECTS_TO {locked: false, trait: 'aquatic'}]->(plaza),
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(exit);"""
