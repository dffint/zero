"""RelateDB in-memory database helper."""

from typing import Any, Dict, List
import relate


def create_session(cypher_script: str | None = None) -> relate.Connection:
    """Create an in-memory Relate connection and execute the cypher script if provided."""
    conn = relate.connect(":memory:")
    if cypher_script:
        execute_cypher(conn, cypher_script)
    return conn


def execute_cypher(conn: relate.Connection, cypher_script: str) -> None:
    """Execute raw Cypher statements separated by semicolons, filtering comments."""
    raw_stmts = [s.strip() for s in cypher_script.split(";") if s.strip()]
    for raw in raw_stmts:
        lines = [line for line in raw.splitlines() if not line.strip().startswith("//")]
        stmt = "\n".join(lines).strip()
        if stmt:
            conn.execute(stmt)
    conn.commit()


def dump_graph(conn: relate.Connection) -> Dict[str, Any]:
    """Extract nodes and edges from the current in-memory graph."""
    nodes = conn.execute(
        "MATCH (n) WHERE NOT n:Level RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props"
    ).fetchall()
    edges = conn.execute(
        "MATCH (s)-[r]->(t) WHERE NOT s:Level AND NOT t:Level RETURN id(r) AS id, type(r) AS type, id(s) AS source, id(t) AS target, properties(r) AS props"
    ).fetchall()
    lvl_row = conn.execute("MATCH (l:Level) RETURN l").fetchone()
    level_meta = dict(lvl_row["l"]) if lvl_row else {}
    return {
        "nodes": nodes,
        "edges": edges,
        "level_meta": level_meta,
    }
