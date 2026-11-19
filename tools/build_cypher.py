import json
from pathlib import Path

path = Path("levels/level-04.json")
level = json.loads(path.read_text())
nodes = level["nodes"]
edges = level["edges"]

alias_map = {}
node_lines = []
for i, n in enumerate(nodes):
    alias = f"n{i}"
    alias_map[n["id"]] = alias
    label = n["labels"][0]
    props = n["props"]
    # format props
    parts = []
    for k,v in props.items():
        if isinstance(v, str):
            parts.append(f"{k}: '{v}'")
        elif isinstance(v, bool):
            parts.append(f"{k}: {str(v).lower()}")
        elif isinstance(v, int):
            parts.append(f"{k}: {v}")
        else:
            parts.append(f"{k}: '{v}'")
    prop_str = ", ".join(parts)
    node_lines.append(f"  ({alias}:{label} {{{prop_str}}})")

edge_lines = []
for e in edges:
    src = alias_map.get(e["source"])
    dst = alias_map.get(e["target"])
    if not src or not dst:
        continue
    rel = e["type"]
    props = e.get("props", {})
    if props:
        parts = []
        for k,v in props.items():
            if isinstance(v, str):
                parts.append(f"{k}: '{v}'")
            elif isinstance(v, bool):
                parts.append(f"{k}: {str(v).lower()}")
            else:
                parts.append(f"{k}: {v}")
        prop_str = " {" + ", ".join(parts) + "}"
    else:
        prop_str = ""
    edge_lines.append(f"  ({src})-[:{rel}{prop_str}]->({dst})")

cypher = "MATCH (n) DETACH DELETE n;\nCREATE\n" + ",\n".join(node_lines + edge_lines) + ";"
level["cypherSeed"] = cypher

path.write_text(json.dumps(level, indent=2))
print("Wrote cypherSeed")
print(cypher[:500])
