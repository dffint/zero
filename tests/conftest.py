"""
tests/conftest.py

Shared pytest fixtures for Relate database connections, test seeds,
and workspace paths.
"""

import os
import sys
from pathlib import Path
import pytest
import relate

# Ensure tools directory is importable
WORKSPACE_ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(WORKSPACE_ROOT / "tools"))
sys.path.insert(0, str(WORKSPACE_ROOT))

DB_PATH = WORKSPACE_ROOT / "data" / "zoo-escape.rl"


@pytest.fixture(scope="session")
def persistent_db_path() -> Path:
    """Returns path to the canonical data/zoo-escape.rl database."""
    assert DB_PATH.exists(), f"Database file not found at {DB_PATH}. Run python tools/build_db.py first."
    return DB_PATH


@pytest.fixture
def persistent_db(persistent_db_path: Path):
    """Provides a read connection to the canonical persistent store."""
    conn = relate.connect(str(persistent_db_path))
    try:
        yield conn
    finally:
        conn.close()


@pytest.fixture
def mem_db():
    """Provides a clean in-memory Relate database instance for testing mutations."""
    conn = relate.connect(":memory:")
    try:
        yield conn
    finally:
        conn.close()


@pytest.fixture
def temp_db_path(tmp_path: Path) -> Path:
    """Provides a path to an isolated temporary .rl database file."""
    return tmp_path / "test_scratch.rl"
