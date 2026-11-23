"""
tests/test_campaign_solvability.py

BDD Campaign Level Solvability & State Invariants.
Mirrors test/bdd/campaign-levels.test.js in Python using pytest and relate-db.
Verifies all 7 campaign levels load cleanly into Relate, satisfy graph invariants,
and solve to 100% squad escape within verified 3-star Par.
"""

import glob
from pathlib import Path
import pytest
import relate
from solver import solve_cypher, solve_relate_db

EXPECTED_PARS = {
    1: 9,
    2: 9,
    3: 12,
    4: 16,
    5: 12,
    6: 22,
    7: 21,
}


def test_declarative_cypher_files_load_and_pass_invariants(mem_db):
    """
    Given the 7 declarative .cypher campaign files,
    When each seed is executed into an in-memory Relate database,
    Then the graph must instantiate valid (:Level), (:Animal), and (:Zone) nodes with exit pathways.
    """
    cypher_files = sorted(glob.glob("levels/level-*.cypher"))
    assert len(cypher_files) == 7, "Must have exactly 7 campaign .cypher files"

    for cpath in cypher_files:
        content = Path(cpath).read_text(encoding="utf-8")
        # Split statements and filter comments
        stmts = [s.strip() for s in content.split(";") if s.strip()]
        for stmt in stmts:
            lines = [line for line in stmt.splitlines() if not line.strip().startswith("//")]
            clean = "\n".join(lines).strip()
            if clean:
                mem_db.execute(clean)
        mem_db.commit()

        # Invariant 1: Level node exists with valid metadata
        lvl = mem_db.execute("MATCH (l:Level) RETURN l").fetchone()["l"]
        assert lvl["id"] in EXPECTED_PARS
        assert lvl["parMoves"] == EXPECTED_PARS[lvl["id"]]
        assert len(lvl["unlockedVerbs"]) >= 4

        # Invariant 2: Animals exist and are in initial unescaped state
        animals = mem_db.execute("MATCH (a:Animal) RETURN a").fetchall()
        assert len(animals) >= 2
        for a in animals:
            props = dict(a["a"])
            assert props.get("escaped") is False
            assert "name" in props
            assert "species" in props

        # Invariant 3: At least one exit zone exists
        exits = mem_db.execute("MATCH (z:Zone {isExit: true}) RETURN count(z) AS c").fetchone()["c"]
        assert exits >= 1

        # Invariant 4: Zones are connected
        corridors = mem_db.execute("MATCH ()-[r:CONNECTS_TO]->() RETURN count(r) AS c").fetchone()["c"]
        assert corridors >= 2


@pytest.mark.parametrize("level_id,expected_par", sorted(EXPECTED_PARS.items()))
def test_campaign_level_solvability_from_cypher(level_id: int, expected_par: int):
    """
    BDD Scenario: Solving each campaign level from standalone .cypher seed.
    """
    cypher_path = Path(f"levels/level-{level_id:02d}.cypher")
    assert cypher_path.exists(), f"Seed file {cypher_path} missing"

    result = solve_cypher(cypher_path.read_text(encoding="utf-8"))

    assert result["solvable"] is True, f"Level {level_id} failed to solve: {result.get('reason')}"
    assert result["par_moves"] == expected_par, (
        f"Level {level_id} par mismatch: got {result['par_moves']}, expected {expected_par}"
    )
    assert len(result["solution_steps"]) == expected_par


@pytest.mark.parametrize("level_id,expected_par", sorted(EXPECTED_PARS.items()))
def test_campaign_level_solvability_from_persistent_store(persistent_db_path: Path, level_id: int, expected_par: int):
    """
    BDD Scenario: Solving each campaign level by querying the persistent store data/zoo-escape.rl.
    """
    result = solve_relate_db(persistent_db_path, level_id=level_id)

    assert result["solvable"] is True, f"Level {level_id} in .rl failed to solve: {result.get('reason')}"
    assert result["par_moves"] == expected_par, (
        f"Level {level_id} in .rl par mismatch: got {result['par_moves']}, expected {expected_par}"
    )
    assert len(result["solution_steps"]) == expected_par


def test_level_1_touch_tank_heist_solution_steps():
    """Detailed BDD step verification for Level 1: The Touch Tank Heist."""
    cypher_path = Path("levels/level-01.cypher")
    res = solve_cypher(cypher_path.read_text(encoding="utf-8"))

    steps = res["solution_steps"]
    assert res["par_moves"] == 9

    # Both Milo and Inky must escape in the solution
    assert any("[ESCAPE] Milo" in s for s in steps)
    assert any("[ESCAPE] Inky" in s for s in steps)
    # Keycard must be picked up and used
    assert any("[TAKE] Inky picks up Keycard" in s for s in steps)
    assert any("[UNLOCK] Inky unlocks" in s for s in steps)


def test_level_2_lockbox_infiltration_solution_steps():
    """Detailed BDD step verification for Level 2: The Lockbox Infiltration."""
    cypher_path = Path("levels/level-02.cypher")
    res = solve_cypher(cypher_path.read_text(encoding="utf-8"))

    steps = res["solution_steps"]
    assert res["par_moves"] == 9

    # Bandit and Milo must escape
    assert any("[ESCAPE] Bandit" in s for s in steps)
    assert any("[ESCAPE] Milo" in s for s in steps)
    # Bandit's lockpick trait must be used on Wall Safe
    assert any("Wall Safe using lockpick trait" in s for s in steps)
