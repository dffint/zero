"""Diagnostic analyzer for unsolvable Zoo Escape levels.

When BFS solver returns a deadlock, this module performs static graph analysis:
- Identifies unreachable zones per animal trait.
- Identifies unreachable or isolated keys / containers.
- Identifies unsatisfied animal desires (WANTS).
- Formulates concise, actionable steering feedback for the LLM retry prompt.
"""

from collections import deque
from typing import Any, Dict, List, Set, Tuple
import relate
from zoogen.core.relate_engine import create_session


def diagnose_failure(cypher_script: str, solver_reason: str) -> str:
    """Analyze the level graph and return a targeted diagnostic string for LLM feedback."""
    conn = create_session(cypher_script)

    animals = conn.execute("MATCH (a:Animal) RETURN id(a) AS id, a.name AS name, a.trait AS trait").fetchall()
    zones = conn.execute("MATCH (z:Zone) RETURN id(z) AS id, z.name AS name, z.isExit AS isExit").fetchall()
    zone_by_id = {z["id"]: z for z in zones}
    exit_zone_ids = {z["id"] for z in zones if z.get("isExit")}

    # Edges
    connects = conn.execute(
        "MATCH (s:Zone)-[r:CONNECTS_TO]->(t:Zone) RETURN id(r) AS id, id(s) AS src, id(t) AS dst, r.locked AS locked, r.lockType AS lockType, r.trait AS trait"
    ).fetchall()

    hints: List[str] = []

    # 1. Animal starting zones & static reachability
    animal_start_zones: Dict[int, int] = {}
    for a in animals:
        zrows = conn.execute(f"MATCH (a:Animal)-[:IN_ZONE]->(z:Zone) WHERE id(a)={a['id']} RETURN id(z) AS zid").fetchall()
        if zrows:
            animal_start_zones[a["id"]] = zrows[0]["zid"]

    # Traversal reachability ignoring locks (optimistic topology check)
    for a in animals:
        aid = a["id"]
        aname = a["name"]
        atrait = a.get("trait", "standard")
        start_zid = animal_start_zones.get(aid)
        if start_zid is None:
            continue

        # BFS reachability ignoring locks
        queue = deque([start_zid])
        visited_optimistic = {start_zid}
        while queue:
            curr = queue.popleft()
            for c in connects:
                # outgoing traversal
                req_trait = c.get("trait")
                if c["src"] == curr and (not req_trait or req_trait == atrait):
                    dst = c["dst"]
                    if dst not in visited_optimistic:
                        visited_optimistic.add(dst)
                        queue.append(dst)
                # incoming bidirectional traversal if no trait restriction
                if c["dst"] == curr and not req_trait:
                    src = c["src"]
                    if src not in visited_optimistic:
                        visited_optimistic.add(src)
                        queue.append(src)

        # Check if animal can reach ANY exit even if all locks were open
        can_reach_exit = bool(visited_optimistic & exit_zone_ids)
        if not can_reach_exit:
            hints.append(
                f"Animal '{aname}' (trait: {atrait}) has NO path to any exit zone even if all doors were unlocked. "
                f"Check corridor connections or trait restrictions around zone '{zone_by_id[start_zid]['name']}'."
            )

    # 2. Check WANTS blockades
    wants_rows = conn.execute(
        "MATCH (a:Animal)-[:WANTS]->(i:Item) RETURN a.name AS aname, i.name AS iname, id(i) AS iid"
    ).fetchall()
    for w in wants_rows:
        aname = w["aname"]
        iname = w["iname"]
        # Where is this item?
        item_loc_zone = conn.execute(f"""
            MATCH (i:Item)-[:IN_ZONE]->(z:Zone) WHERE id(i)={w['iid']} RETURN z.name AS zname
            UNION
            MATCH (c:Container)-[:IN_ZONE]->(z:Zone), (c)-[:CARRIES]->(i:Item) WHERE id(i)={w['iid']} RETURN z.name AS zname
            UNION
            MATCH (carrier:Animal)-[:IN_ZONE]->(z:Zone), (carrier)-[:CARRIES]->(i:Item) WHERE id(i)={w['iid']} RETURN z.name AS zname
        """).fetchall()

        if not item_loc_zone:
            hints.append(f"Animal '{aname}' wants '{iname}', but '{iname}' is not placed in any reachable zone or container.")

    # 2B. Check for immobile animal deadlocks (all animals have WANTS and are isolated)
    immobile_animals = {w["aname"] for w in wants_rows}
    if len(immobile_animals) == len(animals) and len(animals) > 1:
        same_room_pairs = conn.execute("""
            MATCH (a1:Animal)-[:IN_ZONE]->(z:Zone), (a2:Animal)-[:IN_ZONE]->(z)
            WHERE id(a1) < id(a2)
            RETURN a1.name AS a1, a2.name AS a2
        """).fetchall()
        if not same_room_pairs:
            hints.append(
                "Every animal has an unsatisfied WANTS relation and starts in a separate room. "
                "In Zoo Escape, animals with unsatisfied WANTS cannot move or act! "
                "At least one animal must start without WANTS to fetch items, or animals must share a room to trade immediately."
            )

    # 2C. True Fixed-Point Graph Reachability Analysis
    # Checks whether mobile animals can reach zones, keys (carried, floor, or in containers), and doors.
    outside_mobile_animals = [a for a in animals if a["name"] not in immobile_animals]
    reachable_zones: Set[int] = set()
    acquired_keys: Set[str] = set()

    for ma in outside_mobile_animals:
        m_start = animal_start_zones.get(ma["id"])
        if m_start is not None:
            reachable_zones.add(m_start)
        mtrait = ma.get("trait")
        if mtrait == "lockpick":
            acquired_keys.update(["padlock", "cage_lock", "safe_dial"])
        elif mtrait == "heavy":
            acquired_keys.update(["heavy_grate", "pipe_valve"])

        carried_keys = conn.execute(f"""
            MATCH (a:Animal)-[:CARRIES]->(i:Item)
            WHERE id(a)={ma['id']} AND i.unlocks IS NOT NULL
            RETURN i.unlocks AS unlocks
        """).fetchall()
        for ck in carried_keys:
            if ck.get("unlocks"):
                acquired_keys.add(ck["unlocks"])

    # Iterative fixed-point expansion
    changed = True
    while changed:
        changed = False

        # (a) Collect keys from all currently reachable zones (floor items + container items)
        for zid in list(reachable_zones):
            # Floor items
            floor_items = conn.execute(f"""
                MATCH (i:Item)-[:IN_ZONE]->(z:Zone)
                WHERE id(z)={zid} AND i.unlocks IS NOT NULL
                RETURN i.unlocks AS unlocks
            """).fetchall()
            for fi in floor_items:
                u = fi.get("unlocks")
                if u and u not in acquired_keys:
                    acquired_keys.add(u)
                    changed = True

            # Containers in zone
            containers_in_zone = conn.execute(f"""
                MATCH (c:Container)-[:IN_ZONE]->(z:Zone)
                WHERE id(z)={zid}
                RETURN id(c) AS cid, c.locked AS locked, c.lockType AS lockType
            """).fetchall()
            for c in containers_in_zone:
                is_locked = c.get("locked") is True
                clock_type = c.get("lockType")
                if not is_locked or (clock_type and clock_type in acquired_keys):
                    c_items = conn.execute(f"""
                        MATCH (c:Container)-[:CARRIES]->(i:Item)
                        WHERE id(c)={c['cid']} AND i.unlocks IS NOT NULL
                        RETURN i.unlocks AS unlocks
                    """).fetchall()
                    for ci in c_items:
                        u = ci.get("unlocks")
                        if u and u not in acquired_keys:
                            acquired_keys.add(u)
                            changed = True

        # (b) Expand reachable zones through connections
        mobile_traits = {ma.get("trait") for ma in outside_mobile_animals if ma.get("trait")}
        for conn_edge in connects:
            src, dst = conn_edge["src"], conn_edge["dst"]
            is_locked = conn_edge.get("locked") is True
            lock_type = conn_edge.get("lockType")
            req_trait = conn_edge.get("trait")

            can_pass = (not is_locked) or (lock_type and lock_type in acquired_keys)

            if src in reachable_zones and dst not in reachable_zones and can_pass:
                if not req_trait or req_trait in mobile_traits:
                    reachable_zones.add(dst)
                    changed = True

            if dst in reachable_zones and src not in reachable_zones and can_pass:
                if not req_trait or req_trait in mobile_traits:
                    reachable_zones.add(src)
                    changed = True

    # Check each immobile animal: is their starting zone reachable?
    for aid, start_zid in animal_start_zones.items():
        aname = next((a["name"] for a in animals if a["id"] == aid), f"Animal#{aid}")
        if aname in immobile_animals and start_zid not in reachable_zones:
            azname = zone_by_id[start_zid]["name"]
            hints.append(
                f"Immobilized room lockout: Animal '{aname}' in zone '{azname}' has unsatisfied WANTS and cannot act, "
                f"and zone '{azname}' is unreachable by any mobile animal (doors are locked and required keys/traits cannot be reached). "
                f"Ensure a mobile animal can reach the key (on floor, in an openable container, or carried) and unlock a path into '{azname}'."
            )

    # 2D. Search state space explosion hint
    if "Search exceeded" in solver_reason and not hints:
        hints.append(
            "State space explosion: Search exceeded 100,000 states without reaching the exit. "
            "This happens when multiple unconstrained animals can move back and forth across open rooms. "
            "Suggestion: Simplify the topology by gating rooms sequentially or letting some animals escape earlier."
        )

    # 3. Check locked containers and passages for capability unlockability
    locked_containers = conn.execute(
        "MATCH (c:Container {locked: true}) WHERE c.lockType IS NOT NULL RETURN c.name AS cname, c.lockType AS lock_type"
    ).fetchall()

    unlockable_types = {
        r["unlocks"] for r in conn.execute("MATCH (i:Item) WHERE i.unlocks IS NOT NULL RETURN i.unlocks AS unlocks").fetchall()
    }
    animal_traits = {a.get("trait") for a in animals if a.get("trait")}

    for lc in locked_containers:
        lt = lc["lock_type"]
        cname = lc["cname"]
        can_open = (
            lt in unlockable_types or
            ("lockpick" in animal_traits and lt in ("safe_dial", "padlock", "cage_lock")) or
            ("heavy" in animal_traits and lt in ("heavy_grate", "pipe_valve"))
        )
        if not can_open:
            carried = conn.execute(
                f"MATCH (c:Container)-[:CARRIES]->(i:Item) WHERE c.name = '{cname}' RETURN i.name AS iname"
            ).fetchall()
            contents_str = f" carrying {', '.join(it['iname'] for it in carried)}" if carried else ""
            hints.append(
                f"Container '{cname}'{contents_str} is locked with lockType '{lt}', but no item unlocks '{lt}' "
                f"and no animal has a trait to open it. Trapped items cannot be retrieved."
            )

    conn.close()

    if hints:
        return " | ".join(hints)
    return solver_reason
