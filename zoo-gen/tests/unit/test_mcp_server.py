"""Unit tests for Zoo-Gen stateless MCP Server tools."""

from pathlib import Path
from zoogen.mcp_server import (
    zoo_verify_level,
    zoo_decompile_level,
    zoo_build_database,
    zoo_inspect_database,
    zoo_grade_level,
    zoo_evolve_level,
)


def test_mcp_verify_solvable_level():
    sample_cypher = """
    CREATE (lvl:Level {id: 1, title: 'Mini Test', parMoves: 2}),
           (z1:Zone {id: 1, name: 'Chamber', r0: 1, c0: 1, r1: 3, c1: 3, isExit: false}),
           (z2:Zone {id: 2, name: 'Service Exit', r0: 1, c0: 5, r1: 3, c1: 7, isExit: true}),
           (a:Animal {id: 'a1', name: 'Milo', species: 'Monkey', trait: 'climber'}),
           (a)-[:IN_ZONE]->(z1),
           (z1)-[:CONNECTS_TO {locked: false, trait: ''}]->(z2),
           (z2)-[:CONNECTS_TO {locked: false, trait: ''}]->(z1);
    """
    res = zoo_verify_level(sample_cypher)
    assert res["solvable"] is True
    assert res["status"] == "solvable"
    assert res["par_moves"] == 2
    assert len(res["solution_steps"]) == 2


def test_mcp_verify_unsolvable_level():
    deadlock_cypher = """
    CREATE (lvl:Level {id: 2, title: 'Deadlock Test', parMoves: 5}),
           (z1:Zone {id: 1, name: 'Chamber', r0: 1, c0: 1, r1: 3, c1: 3, isExit: false}),
           (z2:Zone {id: 2, name: 'Service Exit', r0: 1, c0: 5, r1: 3, c1: 7, isExit: true}),
           (a:Animal {id: 'a1', name: 'Milo', species: 'Monkey', trait: 'climber'}),
           (k:Item {id: 'VaultKey', name: 'Vault Key', type: 'key', unlocks: 'padlock'}),
           (k)-[:IN_ZONE]->(z2),
           (a)-[:IN_ZONE]->(z1),
           (z1)-[:CONNECTS_TO {locked: true, lockType: 'padlock', keyId: 'VaultKey', trait: ''}]->(z2);
    """
    res = zoo_verify_level(deadlock_cypher)
    assert res["solvable"] is False
    assert res["status"] == "unsolvable"
    assert "Immobilized room lockout" in res["diagnostic"] or "Deadlock" in res["diagnostic"]


def test_mcp_decompile_level():
    sample_cypher = """
    CREATE (lvl:Level {id: 1, title: 'Mini Test', parMoves: 2}),
           (z1:Zone {id: 1, name: 'Chamber', r0: 1, c0: 1, r1: 3, c1: 3, isExit: false}),
           (z2:Zone {id: 2, name: 'Service Exit', r0: 1, c0: 5, r1: 3, c1: 7, isExit: true}),
           (a:Animal {id: 'a1', name: 'Milo', species: 'Monkey', trait: 'climber'}),
           (a)-[:IN_ZONE]->(z1),
           (z1)-[:CONNECTS_TO {locked: false, trait: ''}]->(z2);
    """
    res = zoo_decompile_level(sample_cypher, format="macro")
    assert "Monkey" in res["prompt"]
    assert "rooms" in res["prompt"]


def test_mcp_grade_level():
    sample_cypher = """
    CREATE (lvl:Level {id: 1, title: 'Mini Test', parMoves: 2}),
           (z1:Zone {id: 1, name: 'Chamber', isExit: false}),
           (z2:Zone {id: 2, name: 'Service Exit', isExit: true}),
           (a:Animal {id: 'a1', name: 'Milo', species: 'Monkey', trait: 'climber'}),
           (a)-[:IN_ZONE]->(z1),
           (z1)-[:CONNECTS_TO {locked: false, trait: ''}]->(z2),
           (z2)-[:CONNECTS_TO {locked: false, trait: ''}]->(z1);
    """
    res = zoo_grade_level(sample_cypher)
    assert res.get("solvable") is True
    assert "difficultyScore" in res or "difficulty_score" in res
    assert res.get("minSolutionMoves") == 2


def test_mcp_evolve_level():
    res = zoo_evolve_level(target_difficulty=3.5, squad_size=2, generations=5)
    assert res.get("solvable") is True
    assert "cypher" in res
    assert "Milo" in res["cypher"]
    assert "Inky" in res["cypher"]
    assert res.get("difficulty_score") > 0.0
