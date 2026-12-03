"""Relate Database Compiler and Inspector.

Compiles declarative Cypher level definitions (level-*.cypher) into the
canonical, inspectable persistent Relate database (.rl), and provides
inspection utilities.
"""

import glob
import os
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

import relate


def parse_cypher_statements(cypher_text: str) -> List[str]:
    """Splits a multi-statement Cypher script into individual executable statements."""
    raw_stmts = [s.strip() for s in cypher_text.split(";") if s.strip()]
    clean_stmts = []
    for raw in raw_stmts:
        lines = [line for line in raw.splitlines() if not line.strip().startswith("//")]
        clean = "\n".join(lines).strip()
        if clean:
            clean_stmts.append(clean)
    return clean_stmts


def build_persistent_database(
    levels_dir: str = "levels",
    output_db: str = "data/zoo-escape.rl",
    verbose: bool = True
) -> Dict[str, Any]:
    """
    Compiles all level-*.cypher files from levels_dir into a consolidated Relate database.
    Each level is tagged with a (:Level) node and all member entities are linked via [:IN_LEVEL].
    """
    out_path = Path(output_db)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if out_path.exists():
        out_path.unlink()

    conn = relate.connect(str(out_path))

    cypher_files = sorted(glob.glob(os.path.join(levels_dir, "level-*.cypher")))
    if not cypher_files:
        conn.close()
        raise FileNotFoundError(f"No level-*.cypher files found in {levels_dir}")

    total_levels = 0

    for cpath in cypher_files:
        content = Path(cpath).read_text(encoding="utf-8")
        stmts = parse_cypher_statements(content)

        for stmt in stmts:
            # Skip session-reset / delete statements in consolidated database
            if re.search(r"\bDETACH\s+DELETE\b", stmt, re.IGNORECASE):
                continue

            # Identify node aliases and append IN_LEVEL edges for unified querying
            aliases = re.findall(r"\(([a-zA-Z0-9_]+):([a-zA-Z0-9_]+)", stmt)
            lvl_aliases = [alias for alias, lbl in aliases if lbl == "Level"]
            lvl_alias = lvl_aliases[0] if lvl_aliases else "lvl"
            entity_aliases = [alias for alias, lbl in aliases if lbl != "Level"]
            in_level_rels = [f"  ({a})-[:IN_LEVEL]->({lvl_alias})" for a in entity_aliases]

            if in_level_rels and "CREATE" in stmt.upper():
                stmt = stmt + ",\n" + ",\n".join(in_level_rels)

            conn.execute(stmt)

        total_levels += 1

    conn.commit()

    levels_meta = conn.execute(
        "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
    ).fetchall()
    node_count = conn.execute("MATCH (n) RETURN count(n) AS c").fetchone()["c"]
    rel_count = conn.execute("MATCH ()-[r]->() RETURN count(r) AS c").fetchone()["c"]

    conn.close()

    result = {
        "output_db": str(out_path),
        "total_levels": len(levels_meta),
        "node_count": node_count,
        "relationship_count": rel_count,
        "levels": levels_meta,
    }

    if verbose:
        print(f"📦 Built persistent Relate database: {output_db}")
        print(f"   Nodes: {node_count} | Relationships: {rel_count}")
        print(f"   Compiled {len(levels_meta)} campaign levels into single .rl store:")
        for r in levels_meta:
            print(f"   • Level {r['id']}: '{r['title']}' (Par {r['par']} moves)")

    return result


def inspect_persistent_database(db_path: str = "data/zoo-escape.rl") -> List[Dict[str, Any]]:
    """Inspects a persistent Relate database and returns metadata for all contained levels."""
    p = Path(db_path)
    if not p.exists():
        raise FileNotFoundError(f"Database not found: {p}")

    conn = relate.connect(str(p))
    try:
        levels = conn.execute(
            "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
        ).fetchall()

        detailed = []
        for lvl in levels:
            lid = lvl["id"]
            animals = conn.execute(
                f"MATCH (lvl:Level)<-[:IN_LEVEL]-(a:Animal) WHERE lvl.id = {lid} RETURN a.name AS name"
            ).fetchall()
            animal_names = [a["name"] for a in animals] if animals else []
            detailed.append({
                "id": lid,
                "title": lvl["title"],
                "par": lvl["par"],
                "animals": animal_names,
            })
        return detailed
    finally:
        conn.close()
