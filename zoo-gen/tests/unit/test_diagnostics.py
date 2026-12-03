"""Tests for solver integration and diagnostic feedback generation."""

from zoogen.core.solver import solve_cypher
from zoogen.core.diagnostics import diagnose_failure


def test_golden_levels_all_solve(golden_levels):
    """Every golden level must be solvable by the integrated solver."""
    assert len(golden_levels) == 7
    expected_pars = {
        "level-01.cypher": 9,
        "level-02.cypher": 9,
        "level-03.cypher": 12,
        "level-04.cypher": 16,
        "level-05.cypher": 12,
        "level-06.cypher": 22,
        "level-07.cypher": 21,
    }
    for lvl_path in golden_levels:
        cypher_text = lvl_path.read_text(encoding="utf-8")
        result = solve_cypher(cypher_text)
        assert result["solvable"], f"{lvl_path.name} failed solver: {result.get('reason')}"
        assert result["par_moves"] == expected_pars[lvl_path.name]


def test_diagnostics_detects_stranded_animal():
    """A level where an animal has no path to exit even ignoring locks."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test', parMoves: 5}),
      (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (bandit:Animal {name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
      (z1:Zone {name: 'Room1', isExit: false}),
      (z2:Zone {name: 'ExitZone', isExit: true}),
      (z3:Zone {name: 'IsolatedIsland', isExit: false}),
      (milo)-[:IN_ZONE]->(z1),
      (bandit)-[:IN_ZONE]->(z3),
      (z1)-[:CONNECTS_TO {locked: false}]->(z2);
    """
    res = solve_cypher(cypher)
    assert not res["solvable"]

    hint = diagnose_failure(cypher, res["reason"])
    assert "Animal 'Bandit'" in hint
    assert "IsolatedIsland" in hint


def test_diagnostics_detects_unopenable_container():
    """A level where a critical key is locked in a container with no way to open it."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Safe Trap', parMoves: 5}),
      (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (z1:Zone {name: 'Office', isExit: false}),
      (z2:Zone {name: 'ExitZone', isExit: true}),
      (safe:Container {name: 'Office Safe', locked: true, lockType: 'safe_dial'}),
      (card:Item {name: 'Keycard', unlocks: 'exit_gate'}),
      (milo)-[:IN_ZONE]->(z1),
      (safe)-[:IN_ZONE]->(z1),
      (safe)-[:CARRIES]->(card),
      (z1)-[:CONNECTS_TO {locked: true, lockType: 'exit_gate'}]->(z2);
    """
    res = solve_cypher(cypher)
    assert not res["solvable"]

    hint = diagnose_failure(cypher, res["reason"])
    assert "Container 'Office Safe'" in hint
    assert "safe_dial" in hint
    assert "Trapped items cannot be retrieved" in hint


def test_diagnostics_detects_all_animals_blocked_by_wants():
    """All animals have unsatisfied WANTS in separate rooms, meaning zero moves can be made."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Deadlock Trade', parMoves: 5}),
      (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (bandit:Animal {name: 'Bandit', species: 'Raccoon', trait: 'lockpick'}),
      (z1:Zone {name: 'Room1', isExit: false}),
      (z2:Zone {name: 'Room2', isExit: false}),
      (exit:Zone {name: 'ExitZone', isExit: true}),
      (apple:Item {name: 'Apple'}),
      (banana:Item {name: 'Banana'}),
      (milo)-[:IN_ZONE]->(z1),
      (bandit)-[:IN_ZONE]->(z2),
      (milo)-[:WANTS]->(banana),
      (bandit)-[:WANTS]->(apple),
      (z1)-[:CONNECTS_TO {locked: false}]->(z2),
      (z2)-[:CONNECTS_TO {locked: false}]->(exit);
    """
    res = solve_cypher(cypher)
    assert not res["solvable"]

    hint = diagnose_failure(cypher, res["reason"])
    assert "Every animal has an unsatisfied WANTS relation" in hint
    assert "cannot move or act" in hint


def test_diagnostics_detects_immobilized_room_lockout():
    """An animal has unsatisfied WANTS, all doors to its room are locked, and no outside mobile animal has the key."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Lockout', parMoves: 5}),
      (rex:Animal {name: 'Rex', species: 'Dog', trait: 'standard'}),
      (quack:Animal {name: 'Quack', species: 'Duck', trait: 'swimmer'}),
      (k:Zone {name: 'Kennel', isExit: false}),
      (c:Zone {name: 'Central', isExit: false}),
      (exit:Zone {name: 'ExitZone', isExit: true}),
      (bone:Item {name: 'Bone'}),
      (keyA:Item {name: 'Key A', unlocks: 'gate_a'}),
      (rex)-[:IN_ZONE]->(k),
      (quack)-[:IN_ZONE]->(c),
      (rex)-[:WANTS]->(bone),
      (quack)-[:CARRIES]->(bone),
      (rex)-[:CARRIES]->(keyA),
      (k)-[:CONNECTS_TO {locked: true, lockType: 'gate_a'}]->(c),
      (c)-[:CONNECTS_TO {locked: true, lockType: 'gate_a'}]->(k),
      (c)-[:CONNECTS_TO {locked: false}]->(exit);
    """
    res = solve_cypher(cypher)
    assert not res["solvable"]

    hint = diagnose_failure(cypher, res["reason"])
    assert "Immobilized room lockout" in hint
    assert "Animal 'Rex'" in hint
    assert "Kennel" in hint
    assert "unreachable by any mobile animal" in hint


def test_key_on_floor_or_in_container_is_reachable():
    """A key lying on the floor in a reachable room allows mobile animals to unlock the immobilized room."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Floor Key Reachable', parMoves: 5}),
      (rex:Animal {name: 'Rex', species: 'Dog', trait: 'standard'}),
      (quack:Animal {name: 'Quack', species: 'Duck', trait: 'swimmer'}),
      (k:Zone {name: 'Kennel', isExit: false}),
      (c:Zone {name: 'Central', isExit: false}),
      (exit:Zone {name: 'ExitZone', isExit: true}),
      (bone:Item {name: 'Bone'}),
      (keyA:Item {name: 'Key A', unlocks: 'gate_a'}),
      (rex)-[:IN_ZONE]->(k),
      (quack)-[:IN_ZONE]->(c),
      (keyA)-[:IN_ZONE]->(c),
      (quack)-[:CARRIES]->(bone),
      (rex)-[:WANTS]->(bone),
      (k)-[:CONNECTS_TO {locked: true, lockType: 'gate_a'}]->(c),
      (c)-[:CONNECTS_TO {locked: true, lockType: 'gate_a'}]->(k),
      (c)-[:CONNECTS_TO {locked: false}]->(exit);
    """
    res = solve_cypher(cypher)
    # Rex is in Kennel, Quack is in Central with bone. KeyA is on floor in Central.
    # Quack takes KeyA, unlocks gate_a, traverses to Kennel, trades bone to Rex, both escape!
    assert res["solvable"]
    hint = diagnose_failure(cypher, "ok")
    assert "Immobilized room lockout" not in hint



