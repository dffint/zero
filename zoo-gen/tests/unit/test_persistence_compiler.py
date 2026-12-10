"""Unit and BDD tests for Relate persistent store compilation and inspection.

Verifies:
  - Database compilation from declarative Cypher files into .rl store
  - Schema modeling: (:Level) metadata nodes & [:IN_LEVEL] entity links
  - Inspection utility output
  - ACID transaction guarantees (commit & rollback)
"""

from pathlib import Path
import pytest
import relate
from zoogen.core.compiler import build_persistent_database, inspect_persistent_database


def test_build_persistent_database_and_inspect(tmp_path: Path):
    """Tests compiling Cypher levels into an .rl database and inspecting it."""
    levels_dir = Path(__file__).parent.parent.parent / "fixtures" / "levels"
    target_rl = tmp_path / "compiled_zoo.rl"

    res = build_persistent_database(levels_dir=str(levels_dir), output_db=str(target_rl), verbose=False)
    assert target_rl.exists()
    assert res["total_levels"] >= 1
    assert res["node_count"] > 0
    assert res["relationship_count"] > 0

    inspected = inspect_persistent_database(str(target_rl))
    assert len(inspected) == res["total_levels"]
    assert inspected[0]["id"] == 1
    assert "Milo" in inspected[0]["animals"] or "Inky" in inspected[0]["animals"]


def test_relate_connect_and_level_catalog(persistent_db):
    """Verifies Python relate driver can query campaign levels in data/zoo-escape.rl."""
    res = persistent_db.execute(
        "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
    ).fetchall()

    assert len(res) >= 7, "Persistent store must contain at least 7 campaign levels"
    expected_pars = {1: 9, 2: 9, 3: 12, 4: 16, 5: 12, 6: 22, 7: 21}

    for row in res:
        lid = row["id"]
        if lid in expected_pars:
            assert row["par"] == expected_pars[lid], f"Level {lid} par moves mismatch"
            assert bool(row["title"]), f"Level title missing for {lid}"
            if lid == 1:
                assert row["title"] == "The Touch Tank Heist"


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


def test_acid_commit_and_persistence(temp_db_path: Path):
    """Tests ACID persistence: writes survive disconnect and can be read by a new connection."""
    conn1 = relate.connect(str(temp_db_path))
    conn1.execute("CREATE (a:Animal {name: 'Milo', species: 'Monkey'})")
    conn1.execute("CREATE (z:Zone {name: 'Plaza', isExit: false})")
    conn1.execute("MATCH (a:Animal {name: 'Milo'}), (z:Zone {name: 'Plaza'}) CREATE (a)-[:IN_ZONE]->(z)")
    conn1.commit()
    conn1.close()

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

    conn.execute("CREATE (g:Guard {name: 'Warden', alert: true})")
    conn.rollback()

    res = conn.execute("MATCH (g:Guard) RETURN count(g) AS c").fetchone()
    assert res["c"] == 0, "Rolled-back guard node should not exist in the database"
    conn.close()
