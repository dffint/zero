"""
tests/test_relate_persistence.py

TDD/BDD tests for Relate persistent store (data/zoo-escape.rl).
Verifies:
  - Binary .rl bundle layout & inspection via native CLI
  - Polyglot Python relate-db connectivity
  - Schema modeling: (:Level) metadata nodes & [:IN_LEVEL] entity links
  - ACID transaction guarantees (commit & rollback)
"""

import subprocess
import shutil
from pathlib import Path
import pytest
import relate


def test_persistent_file_exists_and_inspectable(persistent_db_path: Path):
    """
    Requirement Check:
    'Persistent Relate store: a directory or single file judges can inspect.
     We run relate info -d <path> and a handful of Cypher queries against it.'
    """
    assert persistent_db_path.exists(), "Persistent store data/zoo-escape.rl must exist"
    assert persistent_db_path.stat().st_size > 0, "Persistent store must not be empty"

    relate_cli = shutil.which("relate") or "/Users/dhxs/.local/bin/relate"
    if Path(relate_cli).exists():
        proc = subprocess.run(
            [relate_cli, "info", "-d", str(persistent_db_path)],
            capture_output=True,
            text=True,
            check=True
        )
        output = proc.stdout
        assert "layout: .rl bundle" in output
        assert "codec: parquet" in output
        assert "nodes" in output
        assert "relationships" in output


def test_relate_connect_and_level_catalog(persistent_db):
    """Verifies Python relate driver can query all 7 campaign levels in data/zoo-escape.rl."""
    res = persistent_db.execute(
        "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
    ).fetchall()

    assert len(res) == 7, "Persistent store must contain all 7 campaign levels"
    expected_pars = {1: 9, 2: 9, 3: 12, 4: 16, 5: 12, 6: 22, 7: 21}

    for row in res:
        lid = row["id"]
        assert lid in expected_pars, f"Unexpected level id {lid}"
        assert row["par"] == expected_pars[lid], f"Level {lid} par moves mismatch"
        assert row["title"].startswith(f"Level {lid}:"), f"Level title mismatch for {lid}"


def test_level_entities_linked_via_in_level(persistent_db):
    """Verifies that each level's entities are cleanly connected to (:Level) via [:IN_LEVEL]."""
    for lid in range(1, 8):
        animals = persistent_db.execute(f"""
            MATCH (lvl:Level)<-[:IN_LEVEL]-(a:Animal)
            WHERE lvl.id = {lid}
            RETURN a.name AS name, a.species AS species
        """).fetchall()
        assert len(animals) >= 2, f"Level {lid} must have at least 2 animal operatives"

        zones = persistent_db.execute(f"""
            MATCH (lvl:Level)<-[:IN_LEVEL]-(z:Zone)
            WHERE lvl.id = {lid}
            RETURN z.name AS name, z.isExit AS isExit
        """).fetchall()
        assert len(zones) >= 4, f"Level {lid} must have at least 4 zones"
        exits = [z for z in zones if z["isExit"]]
        assert len(exits) >= 1, f"Level {lid} must have at least one exit zone"


def test_level_internal_topologies(persistent_db):
    """Verifies internal CONNECTS_TO corridors exist for each campaign level."""
    for lid in range(1, 8):
        corridors = persistent_db.execute(f"""
            MATCH (lvl:Level)<-[:IN_LEVEL]-(s:Zone)-[r:CONNECTS_TO]->(t:Zone)-[:IN_LEVEL]->(lvl)
            WHERE lvl.id = {lid}
            RETURN r.locked AS locked, r.trait AS trait, r.lockType AS lockType
        """).fetchall()
        assert len(corridors) >= 3, f"Level {lid} must have at least 3 navigational corridors"


def test_acid_commit_and_persistence(temp_db_path: Path):
    """Tests ACID persistence: writes survive disconnect and can be read by a new connection."""
    conn1 = relate.connect(str(temp_db_path))
    conn1.execute("CREATE (a:Animal {name: 'Milo', species: 'Monkey'})")
    conn1.execute("CREATE (z:Zone {name: 'Plaza', isExit: false})")
    conn1.execute("MATCH (a:Animal {name: 'Milo'}), (z:Zone {name: 'Plaza'}) CREATE (a)-[:IN_ZONE]->(z)")
    conn1.commit()
    conn1.close()

    # Reopen database in a completely fresh connection
    conn2 = relate.connect(str(temp_db_path))
    res = conn2.execute("MATCH (a:Animal)-[:IN_ZONE]->(z:Zone) RETURN a.name AS animal, z.name AS zone").fetchall()
    assert len(res) == 1
    assert res[0]["animal"] == "Milo"
    assert res[0]["zone"] == "Plaza"
    conn2.close()


def test_acid_rollback_on_failure(temp_db_path: Path):
    """Tests ACID rollback: uncommitted transactions are cleanly discarded on rollback."""
    conn = relate.connect(str(temp_db_path))
    conn.autocommit = False
    conn.execute("CREATE (c:Container {name: 'Lockbox', locked: true})")
    conn.commit()

    # Uncommitted mutation
    conn.execute("CREATE (g:Guard {name: 'Warden', alert: true})")
    conn.rollback()

    res = conn.execute("MATCH (g:Guard) RETURN count(g) AS c").fetchone()
    assert res["c"] == 0, "Rolled-back guard node should not exist in the database"

    res_box = conn.execute("MATCH (c:Container) RETURN count(c) AS c").fetchone()
    assert res_box["c"] == 1, "Committed container node must persist"
    conn.close()
