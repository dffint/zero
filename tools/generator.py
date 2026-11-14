import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field
# Note: LangChain imports are optional at import time to avoid hard dependency
# in environments without LLM credentials. They will be imported lazily in generate_verified_level.
# from langchain.chat_models import init_chat_model
# from langgraph.store.memory import InMemoryStore
# from langmem import create_manage_memory_tool, create_search_memory_tool

MEMORY_FILE = Path(__file__).parent / "memory_store.json"
NAMESPACE = ("zoo_escape", "generated_levels")


class CandidateLevel(BaseModel):
    title: str = Field(description="Catchy level title, e.g. 'Level 3: The Arctic Pipe Heist'")
    theme_summary: str = Field(description="1-sentence summary of the animals, items, and puzzle hook")
    cypher_seed: str = Field(
        description=(
            "Valid Cypher CREATE script defining :Animal, :Guard, :Item, and :Zone nodes "
            "and :IN_ZONE, :CARRIES, :WANTS, and :CONNECTS_TO relationships."
        )
    )


def hydrate_with_relate(cypher_seed: str) -> Dict[str, Any]:
    """
    Executes a Cypher seed script inside an embedded Python Relate database,
    validates syntax/execution, and extracts normalized {nodes, edges} JSON.
    """
    try:
        import relatedb
    except ImportError as exc:
        raise ImportError(
            "Python 'relatedb' package is required. Install it via `uv pip install relatedb`."
        ) from exc

    db = relatedb.RelateDb()

    statements = [s.strip() for s in cypher_seed.split(";") if s.strip()]
    for stmt in statements:
        if stmt.upper().startswith("MATCH (N) DETACH DELETE"):
            continue
        db.execute(stmt)

    def query_rows(cypher: str) -> List[Dict[str, Any]]:
        raw = db.execute(cypher)
        res = json.loads(raw) if isinstance(raw, str) else raw
        cols = res.get("columns", [])
        rows = res.get("rows", [])
        out = []
        for row in rows:
            if isinstance(row, list):
                out.append({cols[i]: row[i] for i in range(len(cols))})
            else:
                out.append(row)
        return out

    nodes = query_rows("""
        MATCH (n)
        RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props
    """)

    edges = query_rows("""
        MATCH (a)-[r]->(b)
        RETURN id(r) AS id, id(a) AS source, id(b) AS target, type(r) AS type, properties(r) AS props
    """)

    return {"nodes": nodes, "edges": edges}


class PersistentLangMemStore:
    def __init__(self, path: Path = MEMORY_FILE):
        self.path = path
        try:
            from langgraph.store.memory import InMemoryStore
            from langmem import create_manage_memory_tool, create_search_memory_tool
            self.store = InMemoryStore()
            self.manage_tool = create_manage_memory_tool(namespace=NAMESPACE, store=self.store)
            self.search_tool = create_search_memory_tool(namespace=NAMESPACE, store=self.store)
            has_lang = True
        except Exception:
            self.store = None
            has_lang = False
        self.has_lang = has_lang
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            return
        try:
            records = json.loads(self.path.read_text(encoding="utf-8"))
            if self.store:
                for idx, rec in enumerate(records):
                    self.store.put(NAMESPACE, f"lvl_{idx}", rec)
        except Exception:
            pass

    def recall_past_puzzles(self) -> str:
        if not self.has_lang or self.store is None:
            return "LangMem not available."
        items = self.store.search(NAMESPACE)
        if not items:
            return "None yet. This is the first custom level."
        lines = []
        for item in items[-10:]:
            val = item.value
            lines.append(f"- {val.get('title', 'Untitled')}: {val.get('summary', '')}")
        return "\n".join(lines)

    def remember_puzzle(self, level_id: int, title: str, summary: str, par_moves: int) -> None:
        record = {
            "level_id": level_id,
            "title": title,
            "summary": summary,
            "par_moves": par_moves,
        }
        if self.has_lang and self.store:
            self.store.put(NAMESPACE, f"level_{level_id}_{title}", record)
        all_items = []
        if self.has_lang and self.store:
            all_items = [it.value for it in self.store.search(NAMESPACE)]
        else:
            if self.path.exists():
                try:
                    all_items = json.loads(self.path.read_text(encoding="utf-8"))
                except Exception:
                    all_items = []
            all_items.append(record)
        self.path.write_text(json.dumps(all_items, indent=2), encoding="utf-8")


SYSTEM_PROMPT = """You are a senior puzzle level designer for 'Zoo Escape', a graph-driven stealth heist game.
Design a brand-new, clever, solvable level using ONLY these exact node labels, properties, and relationship types:

NODE LABELS & REQUIRED PROPERTIES:
1. :Animal {name: '...', species: '...', emoji: '🐒', trait: 'climber'|'aquatic'|'heavy'|'flyer'|'lockpick', escaped: false}
2. :Guard {name: '...', emoji: '👮'}
3. :Item {name: '...', emoji: '🪪', unlocks: 'security_gate'|'pipe_valve'|'cage_lock'} (omit 'unlocks' for barter food items like 🥜, 🐟, 🍌)
4. :Zone {name: '...', emoji: '🌿', biome: 'grass'|'water'|'sand'|'ice'|'plaza'|'metal'|'exit', isExit: true|false}
   - Include 4 to 6 Zones. Exactly ONE Zone must have isExit: true.

RELATIONSHIP TYPES (5 Universal Verbs):
- (a:Animal)-[:IN_ZONE]->(z:Zone)  [Every Animal & Guard must start in a Zone]
- (i:Item)-[:IN_ZONE]->(z:Zone)    [Loose item on floor] OR (holder)-[:CARRIES]->(i:Item) [Held by Guard or Animal]
- (partner:Animal)-[:WANTS]->(wanted:Item) [Partner trades what they CARRY when given 'wanted' in the same Zone]
- (z1:Zone)-[:CONNECTS_TO {icon: '🚪'|'🕳️'|'🪜', trait: optional, lockType: optional, locked: true|false}]->(z2:Zone)
  - Note: [:CONNECTS_TO] is directional for TRAVERSE! Add reverse [:CONNECTS_TO] edges if animals need to walk both ways.
  - Note: Any Animal carrying an Item with `unlocks: X` can UNLOCK a `locked: true` edge with `lockType: X` from either side.

RULES FOR SOLVABILITY:
- Never place a key item behind the very lock it opens unless another animal can reach it via a trait pipe/vent or trade!
- Use 2 to 3 animals working together with a multi-step barter (:WANTS) or trait-route (:CONNECTS_TO) puzzle.
- Output ONLY valid Cypher CREATE statements in `cypher_seed` (no markdown fences).
"""


def generate_verified_level(
    level_id: int,
    theme: str,
    model_name: str = "openai:gpt-4o-mini",
    max_attempts: int = 5,
) -> Dict[str, Any]:
    """
    Generates a level with an LLM + LangMem history, validates it in Python Relate,
    and proves solvability with the BFS solver (retrying with deadlock feedback if needed).
    """
    from solver import solve_level

    memory = PersistentLangMemStore()
    past_puzzles = memory.recall_past_puzzles()

    # Lazy import LLM
    try:
        from langchain.chat_models import init_chat_model
        llm = init_chat_model(model_name, temperature=0.7)
        structured_llm = llm.with_structured_output(CandidateLevel)
        llm_available = True
    except Exception as exc:
        raise RuntimeError(f"LLM not available. Install langchain/openai and set API keys. Error: {exc}")

    feedback_history: List[str] = []

    for attempt in range(1, max_attempts + 1):
        print(f"🤖 Attempt {attempt}/{max_attempts}: Asking LLM to design '{theme}'...")

        user_prompt = (
            f"Design Level {level_id} with theme: '{theme}'.\n\n"
            f"Previously generated levels (DO NOT repeat these exact setups):\n{past_puzzles}\n"
        )
        if feedback_history:
            user_prompt += "\nYour previous attempt failed verification. Fix these exact issues:\n"
            user_prompt += "\n".join(f"- {fb}" for fb in feedback_history)

        candidate: CandidateLevel = structured_llm.invoke([
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ])

        try:
            graph_snapshot = hydrate_with_relate(candidate.cypher_seed)
        except Exception as cypher_err:
            err_msg = f"Relate Cypher syntax/execution error: {cypher_err}"
            print(f"   ⚠️ {err_msg}")
            feedback_history.append(err_msg)
            continue

        level_obj = {
            "id": level_id,
            "title": candidate.title,
            "subtitle": candidate.theme_summary,
            "parMoves": 10,
            "unlockedVerbs": ["TRAVERSE", "TAKE", "TRADE", "UNLOCK", "ESCAPE"],
            "nodes": graph_snapshot["nodes"],
            "edges": graph_snapshot["edges"],
            "cypherSeed": f"MATCH (n) DETACH DELETE n;\n{candidate.cypher_seed.strip()}",
        }

        solve_res = solve_level(level_obj)
        if not solve_res["solvable"]:
            reason = solve_res["reason"]
            print(f"   ❌ BFS Solver rejected level: {reason}")
            feedback_history.append(f"BFS Solver Deadlock: {reason}")
            continue

        par = solve_res["par_moves"]
        level_obj["parMoves"] = par
        level_obj["solutionSteps"] = solve_res["solution_steps"]

        memory.remember_puzzle(
            level_id=level_id,
            title=candidate.title,
            summary=candidate.theme_summary,
            par_moves=par,
        )

        print(f"   ✅ Verified in Relate & BFS! Solvable in {par} moves.")
        return level_obj

    raise RuntimeError(f"Failed to generate a solvable level after {max_attempts} attempts.")
