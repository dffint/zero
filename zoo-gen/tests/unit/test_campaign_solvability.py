"""BDD Campaign Level Solvability & State Invariants.

Verifies campaign levels in zoo-escape load cleanly into Relate,
satisfy structural invariants, and solve within verified par moves.
"""

from pathlib import Path
import pytest
from zoogen.core.solver import solve_cypher, solve_relate_db

_repo_root = Path(__file__).parent.parent.parent.parent
CAMPAIGN_DIR = (
    _repo_root / "zoo-web" / "levels"
    if (_repo_root / "zoo-web").exists()
    else _repo_root / "zoo-escape" / "levels"
)

EXPECTED_PARS = {
    1: 9,
    2: 9,
    3: 12,
    4: 16,
    5: 12,
    6: 22,
    7: 21,
}


@pytest.mark.parametrize("level_id,expected_par", sorted(EXPECTED_PARS.items()))
def test_campaign_level_solvability_from_cypher(level_id: int, expected_par: int):
    """BDD Scenario: Solving each campaign level from standalone .cypher seed."""
    cypher_path = CAMPAIGN_DIR / f"level-{level_id:02d}.cypher"
    assert cypher_path.exists(), f"Seed file {cypher_path} missing"

    result = solve_cypher(cypher_path.read_text(encoding="utf-8"))

    assert result["solvable"] is True, f"Level {level_id} failed to solve: {result.get('reason')}"
    assert result["par_moves"] == expected_par, (
        f"Level {level_id} par mismatch: got {result['par_moves']}, expected {expected_par}"
    )
    assert len(result["solution_steps"]) == expected_par


@pytest.mark.parametrize("level_id,expected_par", sorted(EXPECTED_PARS.items()))
def test_campaign_level_solvability_from_persistent_store(persistent_db_path: Path, level_id: int, expected_par: int):
    """BDD Scenario: Solving each campaign level by querying the persistent store data/zoo-escape.rl."""
    result = solve_relate_db(persistent_db_path, level_id=level_id)

    assert result["solvable"] is True, f"Level {level_id} in .rl failed to solve: {result.get('reason')}"
    assert result["par_moves"] == expected_par, (
        f"Level {level_id} in .rl par mismatch: got {result['par_moves']}, expected {expected_par}"
    )
    assert len(result["solution_steps"]) == expected_par


def test_level_1_touch_tank_heist_solution_steps():
    """Detailed BDD step verification for Level 1: The Touch Tank Heist."""
    cypher_path = CAMPAIGN_DIR / "level-01.cypher"
    res = solve_cypher(cypher_path.read_text(encoding="utf-8"))

    steps = res["solution_steps"]
    assert res["par_moves"] == 9

    assert any("[ESCAPE] Milo" in s for s in steps)
    assert any("[ESCAPE] Inky" in s for s in steps)
    assert any("[TAKE] Inky picks up Keycard" in s for s in steps)
    assert any("[UNLOCK] Inky unlocks" in s for s in steps)
