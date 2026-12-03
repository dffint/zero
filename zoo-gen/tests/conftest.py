from pathlib import Path
import pytest
import relate

ROOT_DIR = Path(__file__).parent.parent
FIXTURES_DIR = ROOT_DIR / "fixtures" / "levels"
WORKSPACE_ROOT = ROOT_DIR.parent
DEFAULT_DB_PATH = (
    WORKSPACE_ROOT / "zoo-web" / "data" / "zoo-escape.rl"
    if (WORKSPACE_ROOT / "zoo-web").exists()
    else WORKSPACE_ROOT / "zoo-escape" / "data" / "zoo-escape.rl"
)
CAMPAIGN_LEVELS_DIR = (
    WORKSPACE_ROOT / "zoo-web" / "levels"
    if (WORKSPACE_ROOT / "zoo-web").exists()
    else WORKSPACE_ROOT / "zoo-escape" / "levels"
)


@pytest.fixture
def golden_levels():
    """Return all golden .cypher files sorted by level number."""
    return sorted(FIXTURES_DIR.glob("level-*.cypher"))


@pytest.fixture(scope="session")
def persistent_db_path() -> Path:
    """Returns path to the canonical data/zoo-escape.rl database."""
    target = DEFAULT_DB_PATH if DEFAULT_DB_PATH.exists() else ROOT_DIR / "data" / "zoo-escape.rl"
    assert target.exists(), f"Database file not found at {target}. Run zoo-gen build-db first."
    return target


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
    """Provides a temporary path for creating isolated Relate database files."""
    return tmp_path / "temp_store.rl"
