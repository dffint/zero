#!/usr/bin/env python3
"""
tools/build_db.py

Compiles declarative Cypher level definitions (levels/level-*.cypher) into
the canonical, inspectable persistent Relate database: data/zoo-escape.rl.

Each level is compiled with its (:Level) metadata node, and all entities
(Zone, Animal, Item, Container, Guard) are connected via [:IN_LEVEL] relationships.
Judges and players can inspect the persistent store via:
    relate info -d data/zoo-escape.rl
    relate -d data/zoo-escape.rl "MATCH (l:Level) RETURN l.id, l.title, l.parMoves ORDER BY l.id"
"""

import argparse
import glob
import os
import re
import sys
from pathlib import Path
from typing import List

try:
    import relate
except ImportError:
    relate = None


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
) -> int:
    """
    Compiles all levels/*.cypher files into the consolidated data/zoo-escape.rl Relate database.
    Each level is tagged with a (:Level) node and all member entities are linked via [:IN_LEVEL].
    """
    if relate is None:
        print("Error: 'relate-db' is not installed in the current environment.", file=sys.stderr)
        print("Run: uv pip install relate-db", file=sys.stderr)
        return 1

    out_path = Path(output_db)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if out_path.exists():
        out_path.unlink()

    conn = relate.connect(str(out_path))

    cypher_files = sorted(glob.glob(os.path.join(levels_dir, "level-*.cypher")))
    if not cypher_files:
        print(f"Warning: No .cypher files found in {levels_dir}", file=sys.stderr)
        return 1

    total_levels = 0

    for cpath in cypher_files:
        content = Path(cpath).read_text(encoding="utf-8")
        stmts = parse_cypher_statements(content)

        for stmt in stmts:
            # Skip session-reset statements in consolidated database
            if stmt.upper().startswith("MATCH (N) DETACH DELETE N"):
                continue

            # Identify node aliases and append IN_LEVEL edges for unified querying
            aliases = re.findall(r"\(([a-zA-Z0-9_]+):([a-zA-Z0-9_]+)", stmt)
            entity_aliases = [alias for alias, lbl in aliases if lbl != "Level"]
            in_level_rels = [f"  ({a})-[:IN_LEVEL]->(lvl)" for a in entity_aliases]

            if in_level_rels and "CREATE" in stmt.upper():
                stmt = stmt + ",\n" + ",\n".join(in_level_rels)

            conn.execute(stmt)

        total_levels += 1

    conn.commit()

    if verbose:
        res = conn.execute(
            "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
        ).fetchall()
        node_count = conn.execute("MATCH (n) RETURN count(n) AS c").fetchone()["c"]
        rel_count = conn.execute("MATCH ()-[r]->() RETURN count(r) AS c").fetchone()["c"]

        print(f"📦 Built persistent Relate database: {output_db}")
        print(f"   Nodes: {node_count} | Relationships: {rel_count}")
        print(f"   Compiled {len(res)} campaign levels into single .rl store:")
        for r in res:
            print(f"   • Level {r['id']}: '{r['title']}' (Par {r['par']} moves)")

    conn.close()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile declarative Cypher levels into canonical data/zoo-escape.rl")
    parser.add_argument("--levels", default="levels", help="Directory containing level-*.cypher files")
    parser.add_argument("--db", default="data/zoo-escape.rl", help="Output .rl database path")
    args = parser.parse_args()

    return build_persistent_database(levels_dir=args.levels, output_db=args.db)


if __name__ == "__main__":
    sys.exit(main())
