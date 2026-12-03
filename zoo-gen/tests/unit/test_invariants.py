"""Tests for RelateDB graph invariant checker."""

import pytest
from zoogen.core.relate_engine import create_session
from zoogen.core.invariants import check_invariants


def test_golden_levels_pass_invariants(golden_levels):
    """Every campaign golden level must pass all structural invariant checks."""
    assert len(golden_levels) == 7
    for lvl_path in golden_levels:
        cypher_text = lvl_path.read_text(encoding="utf-8")
        conn = create_session(cypher_text)
        violations = check_invariants(conn)
        conn.close()
        error_violations = [v for v in violations if v.severity == "error"]
        assert not error_violations, f"{lvl_path.name} failed invariants: {[v.message for v in error_violations]}"


def test_detects_missing_animal_zone():
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test'}),
      (a:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (z:Zone {name: 'Exit', isExit: true});
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()
    assert any(v.rule == "animal_in_zone" for v in violations)


def test_detects_missing_exit():
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test'}),
      (a:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (z:Zone {name: 'Plaza', isExit: false}),
      (a)-[:IN_ZONE]->(z);
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()
    assert any(v.rule == "has_exit" for v in violations)


def test_detects_unopenable_lock():
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test'}),
      (a:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (z1:Zone {name: 'Room 1', isExit: false}),
      (z2:Zone {name: 'Exit', isExit: true}),
      (a)-[:IN_ZONE]->(z1),
      (z1)-[:CONNECTS_TO {locked: true, lockType: 'impossible_lock'}]->(z2);
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()
    assert any(v.rule == "unopenable_lock" for v in violations)


def test_trait_bypassable_lock_passes():
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test'}),
      (a:Animal {name: 'Ellie', species: 'Elephant', trait: 'heavy'}),
      (z1:Zone {name: 'Room 1', isExit: false}),
      (z2:Zone {name: 'Exit', isExit: true}),
      (a)-[:IN_ZONE]->(z1),
      (z1)-[:CONNECTS_TO {locked: true, lockType: 'pipe_valve'}]->(z2);
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()
    assert not violations


def test_container_carrying_item_must_be_locked():
    """A container carrying items without locked: true violates container_lock_required."""
    cypher = """
    CREATE
      (lvl:Level {id: 1, title: 'Test'}),
      (a:Animal {name: 'Milo', species: 'Monkey', trait: 'climber'}),
      (c:Container {name: 'Open Cooler', emoji: '🧊'}),
      (k:Item {name: 'Key', emoji: '🔑', unlocks: 'gate1'}),
      (z1:Zone {name: 'Pond', isExit: false}),
      (z2:Zone {name: 'Exit', isExit: true}),
      (a)-[:IN_ZONE]->(z1),
      (c)-[:IN_ZONE]->(z1),
      (c)-[:CARRIES]->(k),
      (z1)-[:CONNECTS_TO {locked: true, lockType: 'gate1'}]->(z2);
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()
    assert any(v.rule == "container_lock_required" for v in violations)

