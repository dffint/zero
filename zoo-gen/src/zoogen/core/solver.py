from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import relate
except ImportError:
    relate = None


@dataclass(frozen=True)
class WorldState:
    """Immutable, hashable snapshot of the Zoo Escape graph for BFS exploration."""
    animal_zones: Tuple[Tuple[int, int], ...]        # sorted (animal_id, zone_id)
    animal_escaped: Tuple[Tuple[int, bool], ...]     # sorted (animal_id, is_escaped)
    item_holders: Tuple[Tuple[int, str, int], ...]   # sorted (item_id, 'zone'|'entity'|'container', holder_id)
    unlocked_edges: Tuple[int, ...]                  # sorted edge_ids that have been unlocked
    unlocked_containers: Tuple[int, ...]             # sorted container_ids that have been unlocked
    active_wants: Tuple[Tuple[int, int], ...]        # sorted (animal_id, wanted_item_id)


def solve_level(level_data: Dict[str, Any], max_states: int = 100_000) -> Dict[str, Any]:
    """
    Runs a Breadth-First Search across the 5 universal game verbs
    (TRAVERSE, TAKE, TRADE, UNLOCK, ESCAPE) to prove solvability and compute Par.
    """
    nodes = {n["id"]: n for n in level_data.get("nodes", [])}
    edges = level_data.get("edges", [])

    def get_label(node: Dict[str, Any]) -> str:
        lbls = node.get("labels", [])
        return lbls[0] if isinstance(lbls, list) and lbls else str(lbls)

    animals = {nid: n for nid, n in nodes.items() if get_label(n) == "Animal"}
    guards = {nid: n for nid, n in nodes.items() if get_label(n) == "Guard"}
    containers = {nid: n for nid, n in nodes.items() if get_label(n) == "Container"}
    items = {nid: n for nid, n in nodes.items() if get_label(n) == "Item"}
    zones = {nid: n for nid, n in nodes.items() if get_label(n) == "Zone"}

    if not animals:
        return {"solvable": False, "reason": "Level has no Animal nodes."}
    if not any(z.get("props", {}).get("isExit") for z in zones.values()):
        return {"solvable": False, "reason": "Level has no Zone with isExit=true."}

    # Static topology lookups
    connects_edges = [e for e in edges if e.get("type") == "CONNECTS_TO"]

    # Initial positions and active desires
    init_animal_zones: Dict[int, int] = {}
    init_guard_zones: Dict[int, int] = {}
    init_container_zones: Dict[int, int] = {}
    init_item_holders: Dict[int, Tuple[str, int]] = {}
    init_unlocked_edges: set[int] = set()
    init_unlocked_containers: set[int] = set()
    init_wants: set[Tuple[int, int]] = set()

    for cid, c in containers.items():
        if not c.get("props", {}).get("locked", False):
            init_unlocked_containers.add(cid)

    for e in edges:
        etype = e.get("type")
        src, dst = e.get("source"), e.get("target")
        if etype == "IN_ZONE":
            if src in animals:
                init_animal_zones[src] = dst
            elif src in guards:
                init_guard_zones[src] = dst
            elif src in containers:
                init_container_zones[src] = dst
            elif src in items:
                init_item_holders[src] = ("zone", dst)
        elif etype == "CARRIES":
            if dst in items:
                if src in containers:
                    # Item is inside container
                    if src in init_unlocked_containers and src in init_container_zones:
                        init_item_holders[dst] = ("zone", init_container_zones[src])
                    else:
                        init_item_holders[dst] = ("container", src)
                else:
                    init_item_holders[dst] = ("entity", src)
        elif etype == "CONNECTS_TO":
            if not e.get("props", {}).get("locked", False):
                init_unlocked_edges.add(e["id"])
        elif etype == "WANTS":
            init_wants.add((src, dst))

    # Verify every animal starts in a valid zone
    for aid in animals:
        if aid not in init_animal_zones:
            name = animals[aid].get("props", {}).get("name", aid)
            return {"solvable": False, "reason": f"Animal '{name}' is not linked to any Zone via [:IN_ZONE]."}

    start_state = WorldState(
        animal_zones=tuple(sorted(init_animal_zones.items())),
        animal_escaped=tuple(sorted((aid, bool(animals[aid].get("props", {}).get("escaped", False))) for aid in animals)),
        item_holders=tuple(sorted((iid, htype, hid) for iid, (htype, hid) in init_item_holders.items())),
        unlocked_edges=tuple(sorted(init_unlocked_edges)),
        unlocked_containers=tuple(sorted(init_unlocked_containers)),
        active_wants=tuple(sorted(init_wants)),
    )

    queue = deque([(start_state, [])])
    visited = {start_state}

    while queue:
        state, path = queue.popleft()

        if len(visited) > max_states:
            return {
                "solvable": False,
                "reason": f"Search exceeded {max_states} states without finding an exit.",
                "states_explored": len(visited),
            }

        escaped_map = dict(state.animal_escaped)
        if all(escaped_map.values()):
            return {
                "solvable": True,
                "par_moves": len(path),
                "solution_steps": path,
                "states_explored": len(visited),
            }

        az_map = dict(state.animal_zones)
        ih_map = {iid: (htype, hid) for iid, htype, hid in state.item_holders}
        unlocked_set = set(state.unlocked_edges)
        unlocked_containers_set = set(state.unlocked_containers)
        wants_set = set(state.active_wants)
        blocked_animals = {aid for aid, _ in wants_set}

        # Generate all legal moves for each unescaped animal
        for aid, animal in animals.items():
            if escaped_map.get(aid):
                continue

            aprops = animal.get("props", {})
            aname = aprops.get("name", f"Animal#{aid}")
            atrait = aprops.get("trait")
            curr_zone_id = az_map[aid]
            curr_zone = zones.get(curr_zone_id, {})
            zname = curr_zone.get("props", {}).get("name", f"Zone#{curr_zone_id}")

            carried_items = [
                iid for iid, (htype, hid) in ih_map.items()
                if htype == "entity" and hid == aid
            ]

            # In Zoo Escape, an animal with an unsatisfied desire (WANTS) is blocked
            # and cannot move, pick up items, unlock doors, or escape until traded with.
            if aid in blocked_animals:
                continue

            # 1. VERB: ESCAPE
            if curr_zone.get("props", {}).get("isExit"):
                next_esc = dict(escaped_map)
                next_esc[aid] = True
                next_state = WorldState(
                    animal_zones=state.animal_zones,
                    animal_escaped=tuple(sorted(next_esc.items())),
                    item_holders=state.item_holders,
                    unlocked_edges=state.unlocked_edges,
                    unlocked_containers=state.unlocked_containers,
                    active_wants=state.active_wants,
                )
                if next_state not in visited:
                    visited.add(next_state)
                    queue.append((next_state, path + [f"[ESCAPE] {aname} escapes through {zname}!"]))

            # 2. VERB: TRAVERSE & UNLOCK
            for conn in connects_edges:
                cid = conn["id"]
                src, dst = conn["source"], conn["target"]
                cprops = conn.get("props", {})
                is_locked = cid not in unlocked_set

                # 2A. TRAVERSE (outgoing or standard bidirectional incoming)
                if not is_locked:
                    req_trait = cprops.get("trait")
                    if req_trait == "standard":
                        req_trait = None
                    # Outgoing traversal
                    if src == curr_zone_id and (not req_trait or req_trait == atrait):
                        dest_name = zones.get(dst, {}).get("props", {}).get("name", f"Zone#{dst}")
                        next_az = dict(az_map)
                        next_az[aid] = dst
                        next_state = WorldState(
                            animal_zones=tuple(sorted(next_az.items())),
                            animal_escaped=state.animal_escaped,
                            item_holders=state.item_holders,
                            unlocked_edges=state.unlocked_edges,
                            unlocked_containers=state.unlocked_containers,
                            active_wants=state.active_wants,
                        )
                        if next_state not in visited:
                            visited.add(next_state)
                            queue.append((next_state, path + [f"[TRAVERSE] {aname} moves {zname} -> {dest_name}"]))

                    # Incoming traversal (allowed for standard corridors without one-way trait)
                    if dst == curr_zone_id and not req_trait:
                        dest_name = zones.get(src, {}).get("props", {}).get("name", f"Zone#{src}")
                        next_az = dict(az_map)
                        next_az[aid] = src
                        next_state = WorldState(
                            animal_zones=tuple(sorted(next_az.items())),
                            animal_escaped=state.animal_escaped,
                            item_holders=state.item_holders,
                            unlocked_edges=state.unlocked_edges,
                            unlocked_containers=state.unlocked_containers,
                            active_wants=state.active_wants,
                        )
                        if next_state not in visited:
                            visited.add(next_state)
                            queue.append((next_state, path + [f"[TRAVERSE] {aname} moves {zname} -> {dest_name}"]))

                # 2B. UNLOCK (from either side of a locked gate)
                if is_locked and (src == curr_zone_id or dst == curr_zone_id):
                    lock_type = cprops.get("lockType")
                    matching_keys = [
                        iid for iid in carried_items
                        if items[iid].get("props", {}).get("unlocks") == lock_type
                    ]
                    can_bypass = (
                        (atrait == "heavy" and lock_type in ("pipe_valve", "heavy_grate")) or
                        (atrait == "lockpick" and lock_type in ("cage_lock", "padlock"))
                    )
                    if matching_keys or can_bypass:
                        other_id = dst if src == curr_zone_id else src
                        other_name = zones.get(other_id, {}).get("props", {}).get("name", f"Zone#{other_id}")
                        next_unlocked = tuple(sorted(unlocked_set | {cid}))
                        next_ih = dict(ih_map)

                        # If unlocked using a key, consume key if no other locks of this type remain
                        if matching_keys:
                            key_iid = matching_keys[0]
                            rem_gates = [
                                e["id"] for e in connects_edges
                                if e.get("props", {}).get("locked") and e.get("props", {}).get("lockType") == lock_type
                                and e["id"] not in next_unlocked
                            ]
                            rem_conts = [
                                con_id for con_id, cnode in containers.items()
                                if cnode.get("props", {}).get("locked") and cnode.get("props", {}).get("lockType") == lock_type
                                and con_id not in unlocked_containers_set
                            ]
                            if not rem_gates and not rem_conts:
                                del next_ih[key_iid]

                        next_state = WorldState(
                            animal_zones=state.animal_zones,
                            animal_escaped=state.animal_escaped,
                            item_holders=tuple(sorted((k, v[0], v[1]) for k, v in next_ih.items())),
                            unlocked_edges=next_unlocked,
                            unlocked_containers=state.unlocked_containers,
                            active_wants=state.active_wants,
                        )
                        method = items[matching_keys[0]].get("props", {}).get("name", "Key") if matching_keys else f"{atrait} trait"
                        if next_state not in visited:
                            visited.add(next_state)
                            queue.append((next_state, path + [f"[UNLOCK] {aname} unlocks {other_name} using {method}"]))

            # 2C. UNLOCK CONTAINER (environmental containers in curr_zone_id)
            for cid, cnode in containers.items():
                if init_container_zones.get(cid) == curr_zone_id and cid not in unlocked_containers_set:
                    cprops = cnode.get("props", {})
                    clock_type = cprops.get("lockType")
                    cname = cprops.get("name", "Container")
                    matching_keys = [
                        iid for iid in carried_items
                        if items[iid].get("props", {}).get("unlocks") == clock_type
                    ]
                    can_pick = atrait == "lockpick" and clock_type in ("safe_dial", "cage_lock", "padlock")
                    can_smash = atrait == "heavy" and clock_type in ("heavy_grate", "pipe_valve")

                    if matching_keys or can_pick or can_smash:
                        next_uc = tuple(sorted(unlocked_containers_set | {cid}))
                        next_ih = dict(ih_map)
                        # Drop carried item from container into room
                        for ciid, (htype, hid) in ih_map.items():
                            if htype == "container" and hid == cid:
                                next_ih[ciid] = ("zone", curr_zone_id)

                        # If unlocked using a key, consume key if no other locks of this type remain
                        if matching_keys:
                            key_iid = matching_keys[0]
                            rem_gates = [
                                e["id"] for e in connects_edges
                                if e.get("props", {}).get("locked") and e.get("props", {}).get("lockType") == clock_type
                                and e["id"] not in unlocked_set
                            ]
                            rem_conts = [
                                con_id for con_id, con_node in containers.items()
                                if con_node.get("props", {}).get("locked") and con_node.get("props", {}).get("lockType") == clock_type
                                and con_id not in next_uc
                            ]
                            if not rem_gates and not rem_conts:
                                del next_ih[key_iid]

                        next_state = WorldState(
                            animal_zones=state.animal_zones,
                            animal_escaped=state.animal_escaped,
                            item_holders=tuple(sorted((k, v[0], v[1]) for k, v in next_ih.items())),
                            unlocked_edges=state.unlocked_edges,
                            unlocked_containers=next_uc,
                            active_wants=state.active_wants,
                        )
                        method = items[matching_keys[0]].get("props", {}).get("name", "Key") if matching_keys else f"{atrait} trait"
                        if next_state not in visited:
                            visited.add(next_state)
                            queue.append((next_state, path + [f"[UNLOCK] {aname} opens {cname} using {method}"]))

            # 3. VERB: TAKE (loose items in room OR steal from guard in room)
            for iid, (htype, hid) in ih_map.items():
                iname = items[iid].get("props", {}).get("name", f"Item#{iid}")
                can_take = False
                action_desc = ""

                if htype == "zone" and hid == curr_zone_id:
                    can_take = True
                    action_desc = f"[TAKE] {aname} picks up {iname} in {zname}"
                elif htype == "entity" and hid in guards and init_guard_zones.get(hid) == curr_zone_id:
                    gname = guards[hid].get("props", {}).get("name", "Guard")
                    can_take = True
                    action_desc = f"[TAKE] {aname} steals {iname} from {gname} in {zname}"

                if can_take:
                    # Enforce 1-cargo capacity limit on trade goods (no unlocks or unlocks == 'none')
                    i_unlocks = items[iid].get("props", {}).get("unlocks")
                    is_cargo = not i_unlocks or i_unlocks in ("none", "null")
                    if is_cargo:
                        has_cargo = any(
                            items[ci].get("props", {}).get("unlocks") in (None, "", "none", "null")
                            for ci in carried_items
                        )
                        if has_cargo:
                            continue

                    next_ih = dict(ih_map)
                    next_ih[iid] = ("entity", aid)
                    next_state = WorldState(
                        animal_zones=state.animal_zones,
                        animal_escaped=state.animal_escaped,
                        item_holders=tuple(sorted((k, v[0], v[1]) for k, v in next_ih.items())),
                        unlocked_edges=state.unlocked_edges,
                        unlocked_containers=state.unlocked_containers,
                        active_wants=state.active_wants,
                    )
                    if next_state not in visited:
                        visited.add(next_state)
                        queue.append((next_state, path + [action_desc]))

            # 3B. VERB: DROP (temporarily disabled to test level-05)
            # has_teammate = ...

            # 4. VERB: TRADE (partner animal in same room wants an item we carry)
            for pid, partner in animals.items():
                if pid == aid or escaped_map.get(pid) or az_map.get(pid) != curr_zone_id:
                    continue
                pname = partner.get("props", {}).get("name", f"Animal#{pid}")
                partner_items = [
                    iid for iid, (htype, hid) in ih_map.items()
                    if htype == "entity" and hid == pid
                ]

                for wanted_id in carried_items:
                    if (pid, wanted_id) not in wants_set:
                        continue
                    wname = items[wanted_id].get("props", {}).get("name", "Item")
                    new_wants = tuple(sorted(wants_set - {(pid, wanted_id)}))

                    if partner_items:
                        for reward_id in partner_items:
                            rname = items[reward_id].get("props", {}).get("name", "Reward")
                            next_ih = dict(ih_map)
                            next_ih[wanted_id] = ("entity", pid)
                            next_ih[reward_id] = ("entity", aid)
                            next_state = WorldState(
                                animal_zones=state.animal_zones,
                                animal_escaped=state.animal_escaped,
                                item_holders=tuple(sorted((k, v[0], v[1]) for k, v in next_ih.items())),
                                unlocked_edges=state.unlocked_edges,
                                unlocked_containers=state.unlocked_containers,
                                active_wants=new_wants,
                            )
                            if next_state not in visited:
                                visited.add(next_state)
                                queue.append((next_state, path + [f"[TRADE] {aname} trades {wname} to {pname} for {rname}"]))
                    else:
                        next_ih = dict(ih_map)
                        next_ih[wanted_id] = ("entity", pid)
                        next_state = WorldState(
                            animal_zones=state.animal_zones,
                            animal_escaped=state.animal_escaped,
                            item_holders=tuple(sorted((k, v[0], v[1]) for k, v in next_ih.items())),
                            unlocked_edges=state.unlocked_edges,
                            unlocked_containers=state.unlocked_containers,
                            active_wants=new_wants,
                        )
                        if next_state not in visited:
                            visited.add(next_state)
                            queue.append((next_state, path + [f"[TRADE] {aname} gives {wname} to {pname}"]))

    return {
        "solvable": False,
        "reason": "Deadlock: No valid sequence of moves allows all animals to reach an exit.",
        "states_explored": len(visited),
    }


def solve_cypher(cypher_text: str, max_states: int = 100_000) -> Dict[str, Any]:
    """
    Runs BFS solver directly on a declarative Cypher script by executing it
    into an in-memory Relate database and querying the graph state via Cypher.
    """
    if relate is None:
        raise RuntimeError("The 'relate-db' library is required. Run: uv pip install relate-db")

    conn = relate.connect(":memory:")
    raw_stmts = [s.strip() for s in cypher_text.split(";") if s.strip()]
    for raw in raw_stmts:
        lines = [line for line in raw.splitlines() if not line.strip().startswith("//")]
        stmt = "\n".join(lines).strip()
        if stmt:
            conn.execute(stmt)
    conn.commit()

    lvl_row = conn.execute("MATCH (l:Level) RETURN l").fetchone()
    level_meta = dict(lvl_row["l"]) if lvl_row else {}

    nodes = conn.execute(
        "MATCH (n) WHERE NOT n:Level RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props"
    ).fetchall()
    edges = conn.execute(
        "MATCH (s)-[r]->(t) WHERE NOT s:Level AND NOT t:Level RETURN id(r) AS id, type(r) AS type, id(s) AS source, id(t) AS target, properties(r) AS props"
    ).fetchall()

    conn.close()

    res = solve_level({"nodes": nodes, "edges": edges}, max_states=max_states)
    res["level_meta"] = level_meta
    return res


def solve_relate_db(
    db_path_or_conn: Any,
    level_id: Optional[int] = None,
    max_states: int = 100_000,
) -> Dict[str, Any]:
    """
    Solves a level directly from a persistent Relate database (.rl file or connection).
    """
    import relate
    from pathlib import Path

    should_close = False
    if isinstance(db_path_or_conn, (str, Path)):
        conn = relate.connect(str(db_path_or_conn))
        should_close = True
    else:
        conn = db_path_or_conn

    try:
        if level_id is not None:
            lvl_row = conn.execute(f"MATCH (l:Level) WHERE l.id = {level_id} RETURN l").fetchone()
            level_meta = dict(lvl_row["l"]) if lvl_row else {}

            nodes = conn.execute(f"""
                MATCH (lvl:Level)<-[:IN_LEVEL]-(n)
                WHERE lvl.id = {level_id}
                RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props
            """).fetchall()

            edges = conn.execute(f"""
                MATCH (lvl:Level)<-[:IN_LEVEL]-(s)-[r]->(t)-[:IN_LEVEL]->(lvl)
                WHERE lvl.id = {level_id} AND type(r) <> 'IN_LEVEL'
                RETURN id(r) AS id, type(r) AS type, id(s) AS source, id(t) AS target, properties(r) AS props
            """).fetchall()
        else:
            lvl_row = conn.execute("MATCH (l:Level) RETURN l LIMIT 1").fetchone()
            level_meta = dict(lvl_row["l"]) if lvl_row else {}

            nodes = conn.execute("""
                MATCH (n)
                WHERE NOT n:Level
                RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props
            """).fetchall()

            edges = conn.execute("""
                MATCH (s)-[r]->(t)
                WHERE NOT s:Level AND NOT t:Level AND type(r) <> 'IN_LEVEL'
                RETURN id(r) AS id, type(r) AS type, id(s) AS source, id(t) AS target, properties(r) AS props
            """).fetchall()

        res = solve_level({"nodes": nodes, "edges": edges}, max_states=max_states)
        res["level_meta"] = level_meta
        return res
    finally:
        if should_close:
            conn.close()

