"""Graph invariant checker for Zoo Escape levels using RelateDB queries."""

from dataclasses import dataclass
from typing import List
import relate


@dataclass
class InvariantViolation:
    rule: str
    message: str
    severity: str = "error"  # "error" or "warning"


# Recognized traits that can bypass environmental obstacles
VALID_TRAITS = {"standard", "climber", "aquatic", "lockpick", "swimmer", "heavy"}

# Recognized lock types that have trait-based bypasses
TRAIT_BYPASSABLE_LOCKS = {
    "pipe_valve": {"heavy"},
    "heavy_grate": {"heavy"},
    "cage_lock": {"lockpick"},
    "padlock": {"lockpick"},
    "safe_dial": {"lockpick"},
}


def check_invariants(conn: relate.Connection) -> List[InvariantViolation]:
    """Run declarative Cypher queries to verify all structural rules of a Zoo Escape level."""
    violations: List[InvariantViolation] = []

    # 1. Animal check: must exist, and every Animal must have exactly one [:IN_ZONE]->(:Zone)
    animals = conn.execute("MATCH (a:Animal) RETURN id(a) AS id, a.name AS name, a.trait AS trait").fetchall()
    if not animals:
        violations.append(InvariantViolation(
            rule="has_animals",
            message="Level has no Animal nodes."
        ))
    else:
        for a in animals:
            name = a["name"] or f"Animal#{a['id']}"
            trait = a.get("trait")
            if trait and trait not in VALID_TRAITS:
                violations.append(InvariantViolation(
                    rule="valid_trait",
                    message=f"Animal '{name}' has unrecognized trait '{trait}'. Valid traits: {sorted(VALID_TRAITS)}"
                ))
            zones = conn.execute(
                f"MATCH (a:Animal)-[:IN_ZONE]->(z:Zone) WHERE id(a)={a['id']} RETURN z.name AS zname"
            ).fetchall()
            if len(zones) == 0:
                violations.append(InvariantViolation(
                    rule="animal_in_zone",
                    message=f"Animal '{name}' is not in any Zone via [:IN_ZONE]."
                ))
            elif len(zones) > 1:
                violations.append(InvariantViolation(
                    rule="animal_single_zone",
                    message=f"Animal '{name}' is placed in multiple Zones: {[r['zname'] for r in zones]}."
                ))

    # 2. Exit check: must have at least one Zone with isExit = true
    exits = conn.execute("MATCH (z:Zone) WHERE z.isExit = true RETURN z.name AS name").fetchall()
    if not exits:
        violations.append(InvariantViolation(
            rule="has_exit",
            message="Level has no Zone with isExit = true."
        ))

    # 3. Items & Containers: must be placed in a Zone or carried
    items = conn.execute("MATCH (i:Item) RETURN id(i) AS id, i.name AS name, i.unlocks AS unlocks").fetchall()
    for it in items:
        iname = it["name"] or f"Item#{it['id']}"
        holders = conn.execute(
            f"MATCH (holder)-[r]->(i:Item) WHERE id(i)={it['id']} AND type(r) IN ['IN_ZONE', 'CARRIES'] RETURN type(r) AS rel, labels(holder) AS lbl, holder.name AS hname"
        ).fetchall()
        in_zone = conn.execute(
            f"MATCH (i:Item)-[:IN_ZONE]->(z:Zone) WHERE id(i)={it['id']} RETURN z.name AS zname"
        ).fetchall()
        if not holders and not in_zone:
            violations.append(InvariantViolation(
                rule="item_placed",
                message=f"Item '{iname}' is floating: not in any Zone or carried by any Container/Animal."
            ))

    containers = conn.execute("MATCH (c:Container) RETURN id(c) AS id, c.name AS name, c.lockType AS lockType, c.locked AS locked").fetchall()
    for c in containers:
        cname = c["name"] or f"Container#{c['id']}"
        czones = conn.execute(
            f"MATCH (c:Container)-[:IN_ZONE]->(z:Zone) WHERE id(c)={c['id']} RETURN z.name AS zname"
        ).fetchall()
        if not czones:
            violations.append(InvariantViolation(
                rule="container_placed",
                message=f"Container '{cname}' is not placed in any Zone via [:IN_ZONE]."
            ))

    # 4. Lock solvability check: locks must correspond to an Item.unlocks OR be bypassable by an animal trait present in level
    present_traits = {a["trait"] for a in animals if a.get("trait")}
    unlocked_types = {it["unlocks"] for it in items if it.get("unlocks")}

    # Check container locks
    for c in containers:
        cname = c["name"] or f"Container#{c['id']}"
        carried = conn.execute(
            f"MATCH (c:Container)-[:CARRIES]->(i:Item) WHERE id(c)={c['id']} RETURN i.name AS iname"
        ).fetchall()
        if carried and not c.get("locked"):
            carried_names = ", ".join(it["iname"] for it in carried)
            violations.append(InvariantViolation(
                rule="container_lock_required",
                message=(
                    f"Container '{cname}' carries item(s) '{carried_names}' but is missing locked: true. "
                    f"In Zoo Escape, containers carrying items must have locked: true and an explicit lockType (e.g. padlock, safe_dial), "
                    f"or the items must be placed directly in the zone floor via (item)-[:IN_ZONE]->(zone)."
                )
            ))
        elif c.get("locked"):
            lt = c.get("lockType")
            if not lt:
                violations.append(InvariantViolation(
                    rule="lock_type_specified",
                    message=f"Container '{cname}' is locked but has no lockType."
                ))
            else:
                bypass_traits = TRAIT_BYPASSABLE_LOCKS.get(lt, set())
                can_bypass = bool(bypass_traits & present_traits)
                has_key = lt in unlocked_types
                if not has_key and not can_bypass:
                    violations.append(InvariantViolation(
                        rule="unopenable_lock",
                        message=f"Container '{cname}' lockType '{lt}' cannot be opened: no Item unlocks '{lt}' and no animal has bypass traits {bypass_traits}."
                    ))

    # Check connection edge locks
    conn_edges = conn.execute(
        "MATCH (s:Zone)-[r:CONNECTS_TO]->(t:Zone) WHERE r.locked = true RETURN id(r) AS id, s.name AS sname, t.name AS tname, r.lockType AS lockType"
    ).fetchall()
    for e in conn_edges:
        lt = e.get("lockType")
        if not lt:
            violations.append(InvariantViolation(
                rule="lock_type_specified",
                message=f"Connection '{e['sname']} -> {e['tname']}' is locked but has no lockType."
            ))
        else:
            bypass_traits = TRAIT_BYPASSABLE_LOCKS.get(lt, set())
            can_bypass = bool(bypass_traits & present_traits)
            has_key = lt in unlocked_types
            if not has_key and not can_bypass:
                violations.append(InvariantViolation(
                    rule="unopenable_lock",
                    message=f"Gate '{e['sname']} -> {e['tname']}' with lockType '{lt}' cannot be opened: no Item unlocks it and no animal can bypass."
                ))

    # 5. Wants check: any animal with WANTS must target a valid item held by another animal or in level
    wants_edges = conn.execute(
        "MATCH (a:Animal)-[:WANTS]->(i:Item) RETURN a.name AS aname, i.name AS iname, id(i) AS item_id"
    ).fetchall()
    for w in wants_edges:
        iid = w["item_id"]
        # Ensure item exists in level
        item_exists = any(it["id"] == iid for it in items)
        if not item_exists:
            violations.append(InvariantViolation(
                rule="wants_existing_item",
                message=f"Animal '{w['aname']}' wants nonexistent Item '{w['iname']}'."
            ))

    return violations
