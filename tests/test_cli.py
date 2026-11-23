"""
tests/test_cli.py

Unit tests for Zoo Escape Relate-native Python CLI (tools/zoo_cli.py).
Tests inspect, verify, and build-db operations.
"""

import subprocess
import sys
from pathlib import Path
import pytest

PYTHON_EXE = sys.executable
CLI_PATH = Path("tools/zoo_cli.py")


def test_cli_inspect_persistent_store(persistent_db_path: Path):
    """Verifies `zoo_cli.py inspect` prints a formatted table of all campaign levels."""
    proc = subprocess.run(
        [PYTHON_EXE, str(CLI_PATH), "inspect", str(persistent_db_path)],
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


def test_cli_verify_cypher_file():
    """Verifies `zoo_cli.py verify` solves a .cypher level using embedded Relate."""
    proc = subprocess.run(
        [PYTHON_EXE, str(CLI_PATH), "verify", "levels/level-01.cypher"],
        capture_output=True,
        text=True,
        check=True
    )
    output = proc.stdout
    assert "SOLVABLE in 9 moves!" in output
    assert "[ESCAPE] Milo" in output
    assert "[ESCAPE] Inky" in output


def test_cli_verify_persistent_store_level(persistent_db_path: Path):
    """Verifies `zoo_cli.py verify` can verify a specific level directly within .rl store."""
    proc = subprocess.run(
        [PYTHON_EXE, str(CLI_PATH), "verify", str(persistent_db_path), "--level", "2"],
        capture_output=True,
        text=True,
        check=True
    )
    output = proc.stdout
    assert "SOLVABLE in 9 moves!" in output
    assert "Bandit" in output


def test_cli_build_db_reproducible(tmp_path: Path):
    """Verifies `zoo_cli.py build-db` can cleanly compile a new .rl database."""
    target_rl = tmp_path / "custom_zoo.rl"
    proc = subprocess.run(
        [PYTHON_EXE, str(CLI_PATH), "build-db", "--levels", "levels", "--out", str(target_rl)],
        capture_output=True,
        text=True,
        check=True
    )
    assert target_rl.exists()
    assert "Built persistent Relate database" in proc.stdout
