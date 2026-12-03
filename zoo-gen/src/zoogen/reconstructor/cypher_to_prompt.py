"""Query-driven Cypher to natural language prompt reconstructor using RelateDB.

Supports two formats:
1. 'spec' (default): Concise, human-readable mechanical specification.
2. 'macro': Terse, high-level generative constraint prompt for procedural puzzle generation.
"""

from typing import Dict, List, Optional
import relate
from zoogen.core.relate_engine import create_session
from zoogen.core.species import CANONICAL_CHARACTERS


def _reconstruct_spec(conn) -> str:
    """Reconstruct a streamlined mechanical specification."""
    lines: List[str] = []

    # 1. Desires (WANTS)
    wants_rows = conn.execute(
        "MATCH (a:Animal)-[:WANTS]->(i:Item) RETURN a.name AS aname, i.name AS iname"
    ).fetchall()
    wants_by_animal = {r["aname"]: r["iname"] for r in wants_rows}

    # 2. Animals and Starting Zones
    animals = conn.execute(
        "MATCH (a:Animal) RETURN id(a) AS id, a.name AS name, a.species AS species, a.trait AS trait ORDER BY a.name"
    ).fetchall()

    for a in animals:
        aname = a["name"]
        species = a.get("species", "Animal")
        trait = a.get("trait", "standard")
        zone_rows = conn.execute(
            f"MATCH (a:Animal)-[:IN_ZONE]->(z:Zone) WHERE id(a)={a['id']} RETURN z.name AS zname"
        ).fetchall()
        zname = zone_rows[0]["zname"] if zone_rows else "Unknown"

        # Check if trait is the default canonical trait for this species
        canon = CANONICAL_CHARACTERS.get(species.lower())
        if canon and canon["trait"] == trait:
            desc = f"{aname} ({species}) starts in {zname}."
        elif trait and trait != "standard":
            desc = f"{aname} ({species}, trait: {trait}) starts in {zname}."
        else:
            desc = f"{aname} ({species}) starts in {zname}."

        if aname in wants_by_animal:
            desc += f" Wants: {wants_by_animal[aname]}."
        lines.append(desc)

    # 3. Containers
    containers = conn.execute(
        "MATCH (c:Container) RETURN id(c) AS id, c.name AS name, c.lockType AS lockType, c.locked AS locked ORDER BY c.name"
    ).fetchall()
    for c in containers:
        cname = c["name"]
        lt = c.get("lockType", "")
        zone_rows = conn.execute(
            f"MATCH (c:Container)-[:IN_ZONE]->(z:Zone) WHERE id(c)={c['id']} RETURN z.name AS zname"
        ).fetchall()
        zname = zone_rows[0]["zname"] if zone_rows else "Unknown"
        if c.get("locked") and lt:
            lines.append(f"{cname} is in {zname} (locked: {lt}).")
        else:
            lines.append(f"{cname} is in {zname}.")

    # 4. Items (in room, inside container, or carried by animal)
    items = conn.execute(
        "MATCH (i:Item) RETURN id(i) AS id, i.name AS name, i.unlocks AS unlocks ORDER BY i.name"
    ).fetchall()
    for it in items:
        iname = it["name"]
        unlocks = it.get("unlocks")

        in_zone_rows = conn.execute(
            f"MATCH (i:Item)-[:IN_ZONE]->(z:Zone) WHERE id(i)={it['id']} RETURN z.name AS zname"
        ).fetchall()
        carried_by_container = conn.execute(
            f"MATCH (c:Container)-[:CARRIES]->(i:Item) WHERE id(i)={it['id']} RETURN c.name AS cname"
        ).fetchall()
        carried_by_animal = conn.execute(
            f"MATCH (a:Animal)-[:CARRIES]->(i:Item) WHERE id(i)={it['id']} RETURN a.name AS aname"
        ).fetchall()

        if in_zone_rows:
            loc_desc = f"in {in_zone_rows[0]['zname']}"
        elif carried_by_container:
            loc_desc = f"inside {carried_by_container[0]['cname']}"
        elif carried_by_animal:
            loc_desc = f"carried by {carried_by_animal[0]['aname']}"
        else:
            loc_desc = "in an unknown location"

        if unlocks and unlocks != "none":
            lines.append(f"{iname} is {loc_desc} (unlocks: {unlocks}).")
        else:
            lines.append(f"{iname} is {loc_desc}.")

    # 5. Exit Zones
    exit_zones = conn.execute(
        "MATCH (z:Zone {isExit: true}) RETURN z.name AS name ORDER BY z.name"
    ).fetchall()
    for z in exit_zones:
        lines.append(f"{z['name']} is the exit zone.")

    # 6. Passages (CONNECTS_TO)
    connections = conn.execute("""
        MATCH (s:Zone)-[r:CONNECTS_TO]->(t:Zone)
        RETURN s.name AS sname, t.name AS tname, r.locked AS locked, r.lockType AS lockType, r.trait AS trait
        ORDER BY s.name, t.name
    """).fetchall()

    for conn_edge in connections:
        sname = conn_edge["sname"]
        tname = conn_edge["tname"]
        locked = conn_edge.get("locked", False)
        lock_type = conn_edge.get("lockType")
        trait = conn_edge.get("trait")

        if locked and lock_type:
            lines.append(f"{sname} connects to {tname} (locked: {lock_type}).")
        elif trait:
            lines.append(f"{sname} connects to {tname} ({trait} only).")
        else:
            lines.append(f"{sname} connects to {tname}.")

    return "\n".join(lines)


def _reconstruct_macro(conn) -> str:
    """Reconstruct a macro / archetype constraint prompt for procedural generation."""
    # Zone stats
    zone_count_row = conn.execute("MATCH (z:Zone) RETURN count(z) AS cnt").fetchone()
    zone_count = zone_count_row["cnt"] if zone_count_row else 0

    exit_rows = conn.execute("MATCH (z:Zone {isExit: true}) RETURN z.name AS name").fetchall()
    exit_name = exit_rows[0]["name"] if exit_rows else "Service Exit"

    # Animal stats
    animal_rows = conn.execute("MATCH (a:Animal) RETURN a.species AS species, a.name AS name ORDER BY a.name").fetchall()
    species_list = [a["species"] for a in animal_rows if a.get("species")]
    species_str = ", ".join(species_list) if species_list else "Animals"

    # Obstacles & Trades
    lock_row = conn.execute("MATCH ()-[r:CONNECTS_TO {locked: true}]->() RETURN count(r) AS cnt").fetchone()
    lock_count = lock_row["cnt"] if lock_row else 0

    trait_row = conn.execute("MATCH ()-[r:CONNECTS_TO]->() WHERE r.trait IS NOT NULL RETURN count(r) AS cnt").fetchone()
    trait_count = trait_row["cnt"] if trait_row else 0

    trade_row = conn.execute("MATCH ()-[r:WANTS]->() RETURN count(r) AS cnt").fetchone()
    trade_count = trade_row["cnt"] if trade_row else 0

    container_row = conn.execute("MATCH (c:Container) RETURN count(c) AS cnt").fetchone()
    container_count = container_row["cnt"] if container_row else 0

    lvl_row = conn.execute("MATCH (l:Level) RETURN l.parMoves AS par").fetchone()
    par = lvl_row["par"] if lvl_row and lvl_row.get("par") and lvl_row["par"] > 0 else None

    prompt_lines = [
        "Create a zoo escape level with:",
        f"- {zone_count} rooms (one is {exit_name})",
        f"- {len(animal_rows)} animals: {species_str}",
        f"- {lock_count} locked gates",
    ]
    if trait_count > 0:
        prompt_lines.append(f"- {trait_count} trait-restricted passages")
    if trade_count > 0:
        prompt_lines.append(f"- {trade_count} item trades")
    if container_count > 0:
        prompt_lines.append(f"- {container_count} containers")
    if par:
        prompt_lines.append(f"- Target difficulty par: ~{par} moves")

    return "\n".join(prompt_lines)


def reconstruct_prompt(cypher_script: str, format: str = "spec") -> str:
    """
    Reconstruct natural language prompt from Cypher script.
    
    :param cypher_script: The Cypher CREATE statement text.
    :param format: 'spec' for concise deterministic specification,
                   'macro' for high-level generative archetype prompt.
    """
    conn = create_session(cypher_script)
    try:
        if format.lower() == "macro":
            return _reconstruct_macro(conn)
        else:
            return _reconstruct_spec(conn)
    finally:
        conn.close()
