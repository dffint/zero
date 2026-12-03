"""Graph normalizer for auto-backfilling schema defaults on raw LLM outputs."""

import re
from typing import Any, Dict
from zoogen.core.species import lookup_species_defaults, CANONICAL_CHARACTERS

ITEM_EMOJIS: Dict[str, str] = {
    "keycard": "🪪",
    "key": "🔑",
    "bronze key": "🗝️",
    "valve": "🔩",
    "valve handle": "🔩",
    "peanut": "🥜",
    "fish": "🐟",
    "banana": "🍌",
    "apple": "🍎",
    "wrench": "🔧",
    "crowbar": "🪓",
    "lockpick": "📎",
}
DEFAULT_ITEM_EMOJI = "📦"


def _parse_props(prop_str: str) -> Dict[str, str]:
    """Parse key: value properties from inside { ... }."""
    props: Dict[str, str] = {}
    for part in re.finditer(r"(\w+)\s*:\s*('[^']*'|\"[^\"]*\"|[^,\}]+)", prop_str):
        k = part.group(1).strip()
        v = part.group(2).strip()
        # strip quotes if string
        if (v.startswith("'") and v.endswith("'")) or (v.startswith('"') and v.endswith('"')):
            v = v[1:-1]
        props[k] = v
    return props


def _format_props(props: Dict[str, Any]) -> str:
    """Format props dictionary back to Cypher key: value syntax."""
    parts = []
    for k, v in props.items():
        if isinstance(v, bool):
            parts.append(f"{k}: {str(v).lower()}")
        elif isinstance(v, (int, float)):
            parts.append(f"{k}: {v}")
        elif str(v).lower() in ("true", "false"):
            parts.append(f"{k}: {v.lower()}")
        elif str(v).isdigit():
            parts.append(f"{k}: {v}")
        else:
            esc = str(v).replace("'", "\\'")
            parts.append(f"{k}: '{esc}'")
    return ", ".join(parts)


def normalize_animal_node(match: re.Match) -> str:
    alias = match.group(1).strip()
    props = _parse_props(match.group(2))

    species = props.get("species")
    name = props.get("name")
    resolved = lookup_species_defaults(species=species, name=name)

    props.setdefault("name", resolved["name"])
    props.setdefault("species", resolved["species"])
    props.setdefault("trait", resolved["trait"])
    props.setdefault("emoji", resolved["emoji"])
    props.setdefault("escaped", "false")

    return f"({alias}:Animal {{{_format_props(props)}}})"


def normalize_zone_node(match: re.Match) -> str:
    alias = match.group(1).strip()
    props = _parse_props(match.group(2))

    name = props.get("name", "")
    is_exit_hint = "exit" in name.lower() or "exit" in alias.lower()
    if is_exit_hint and ("isExit" not in props or props["isExit"].lower() != "true"):
        props["isExit"] = "true"
    elif "isExit" not in props:
        props["isExit"] = "false"

    if "emoji" not in props:
        if props.get("isExit") == "true":
            props["emoji"] = "🚪"
        else:
            props["emoji"] = "🌿"

    return f"({alias}:Zone {{{_format_props(props)}}})"


def normalize_item_node(match: re.Match) -> str:
    alias = match.group(1).strip()
    props = _parse_props(match.group(2))

    name = props.get("name", "")
    if "emoji" not in props:
        props["emoji"] = ITEM_EMOJIS.get(name.lower(), DEFAULT_ITEM_EMOJI)

    return f"({alias}:Item {{{_format_props(props)}}})"


def normalize_connects_edge(match: re.Match) -> str:
    edge_type = match.group(1).strip()
    props = _parse_props(match.group(2))

    if "lockType" in props and "locked" not in props:
        props["locked"] = "true"
    elif "locked" not in props:
        props["locked"] = "false"

    # 'standard' is not a barrier trait (unlike climber/swimmer/heavy); strip it so corridors are bidirectional
    if props.get("trait") == "standard":
        del props["trait"]

    return f"[:{edge_type} {{{_format_props(props)}}}]"


def normalize_cypher(cypher_text: str) -> str:
    """
    Scans and normalizes node and relationship definitions in Cypher statements.
    Ensures animals, zones, items, and passages satisfy engine invariants.
    """
    # 1. Animals: (alias:Animal { ... })
    cypher_text = re.sub(
        r"\((\w+)\s*:\s*Animal\s*\{([^}]*)\}\)",
        normalize_animal_node,
        cypher_text,
    )

    # 2. Zones: (alias:Zone { ... })
    cypher_text = re.sub(
        r"\((\w+)\s*:\s*Zone\s*\{([^}]*)\}\)",
        normalize_zone_node,
        cypher_text,
    )

    # 3. Items: (alias:Item { ... })
    cypher_text = re.sub(
        r"\((\w+)\s*:\s*Item\s*\{([^}]*)\}\)",
        normalize_item_node,
        cypher_text,
    )

    # 4. Connects edges: [:CONNECTS_TO { ... }]
    cypher_text = re.sub(
        r"\[:(\w*CONNECTS_TO\w*)\s*\{([^}]*)\}\]",
        normalize_connects_edge,
        cypher_text,
    )

    return cypher_text
