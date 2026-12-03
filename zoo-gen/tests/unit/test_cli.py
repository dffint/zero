"""Unit and integration tests for Zoo-Gen CLI commands.

Tests:
  - inspect: Inspect persistent store
  - verify: Verify level solvability (text & JSON)
  - build-db: Compile .cypher levels to .rl database
  - decompile: Reconstruct prompt from Cypher
"""

import json
import subprocess
import sys
from pathlib import Path
import pytest

PYTHON_EXE = sys.executable
CLI_MODULE = "zoogen.cli"
ROOT_DIR = Path(__file__).parent.parent.parent
CAMPAIGN_LEVELS = (
    ROOT_DIR.parent / "zoo-web" / "levels"
    if (ROOT_DIR.parent / "zoo-web").exists()
    else ROOT_DIR.parent / "zoo-escape" / "levels"
)


def test_cli_inspect_persistent_store(persistent_db_path: Path):
    """Verifies `zoo-gen inspect` prints a formatted table of all campaign levels."""
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "inspect", str(persistent_db_path)],
        capture_output=True,
        text=True,
        check=True
    )
    output = proc.stdout
    assert "Relate Persistent Store" in output
    assert "Level 1: The Touch Tank Heist" in output
    assert "Level 7: The Grand Zoo Breakout" in output
    assert "Milo" in output
    assert "Inky" in output


def test_cli_inspect_json(persistent_db_path: Path):
    """Verifies `zoo-gen inspect --json` outputs machine-readable JSON."""
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "inspect", str(persistent_db_path), "--json"],
        capture_output=True,
        text=True,
        check=True
    )
    data = json.loads(proc.stdout)
    assert isinstance(data, list)
    assert len(data) >= 7
    assert data[0]["id"] == 1
    assert data[0]["par"] == 9


def test_cli_verify_cypher_file():
    """Verifies `zoo-gen verify` solves a .cypher level and prints step trace."""
    lvl1 = CAMPAIGN_LEVELS / "level-01.cypher"
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "verify", str(lvl1)],
        capture_output=True,
        text=True,
        check=True
    )
    output = proc.stdout
    assert "Solvable in 9 moves" in output
    assert "[ESCAPE] Milo" in output
    assert "[ESCAPE] Inky" in output


def test_cli_verify_json():
    """Verifies `zoo-gen verify --json` outputs structured verification telemetry."""
    lvl1 = CAMPAIGN_LEVELS / "level-01.cypher"
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "verify", str(lvl1), "--json"],
        capture_output=True,
        text=True,
        check=True
    )
    data = json.loads(proc.stdout)
    assert data["solvable"] is True
    assert data["status"] == "solvable"
    assert data["par_moves"] == 9
    assert len(data["solution_steps"]) == 9


def test_cli_decompile():
    """Verifies `zoo-gen decompile` extracts prompt specifications."""
    lvl1 = CAMPAIGN_LEVELS / "level-01.cypher"
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "decompile", "-i", str(lvl1)],
        capture_output=True,
        text=True,
        check=True
    )
    assert "Octopus" in proc.stdout
    assert "Monkey" in proc.stdout


def test_cli_build_db_reproducible(tmp_path: Path):
    """Verifies `zoo-gen build-db` compiles a clean .rl database."""
    target_rl = tmp_path / "custom_zoo.rl"
    proc = subprocess.run(
        [PYTHON_EXE, "-m", CLI_MODULE, "build-db", "--levels", str(CAMPAIGN_LEVELS), "--out", str(target_rl)],
        capture_output=True,
        text=True,
        check=True
    )
    assert target_rl.exists()
    assert "Built persistent Relate database" in proc.stdout
