# Zoo Escape

**One-line pitch:** A connected-data heist game where animals traverse a zoo graph powered by Relate by Neo4j.

## Use case
Players plan and execute multi-step escapes using graph relationships between Animals, Zones, Items, Containers, and Barriers. Relationships matter: `IN_ZONE`, `CONNECTS_TO`, `CARRIES`, `INSIDE`, `WANTS`, and `IN_LEVEL` determine feasible moves and game state. The graph model makes agent-like planning explicit and verifiable through pure Cypher.

## Relate-Native Architecture & Persistence

### 1. Persistent Relate Store (Canonical Database)
- **Path:** `data/zoo-escape.rl`
- **Format:** Single-file Relate binary bundle (Parquet codec, format v5).
- **Inspection with Native CLI:**
  ```bash
  # Inspect bundle layout, node counts, and storage metrics:
  relate info -d data/zoo-escape.rl

  # Query campaign level catalog:
  relate -d data/zoo-escape.rl "MATCH (l:Level) RETURN l.id, l.title, l.parMoves ORDER BY l.id"

  # Query animal squad roster across all levels:
  relate -d data/zoo-escape.rl "MATCH (lvl:Level)<-[:IN_LEVEL]-(a:Animal) RETURN lvl.id AS level, a.name, a.species, a.trait ORDER BY level, a.name"
  ```

### 2. Declarative Level Seeds (.cypher)
Campaign levels are authored in standalone declarative Cypher files under `levels/`:
- `levels/level-01.cypher` through `levels/level-07.cypher`
- Each file embeds metadata via a `(:Level {id, title, subtitle, parMoves, unlockedVerbs})` node and sets up the full topological graph.
- Recompile database at any time:
  ```bash
  python tools/build_db.py
  ```

### 3. Polyglot Architecture & In-Browser Play
- **Browser Client:** Relate-WASM runs in-browser (with OPFS durable storage option), loading `.cypher` seeds and executing game actions as parameterized Cypher mutations.
- **Python Driver:** `relate-db` connects directly to `data/zoo-escape.rl` or runs in-memory Cypher solvers with microsecond latency.

## Setup and Run

### Prerequisites
- Bun >=1.0, Node 18+
- Python >=3.10 with `uv` or `pip`

### Install Dependencies
```bash
bun install
uv pip install -r tools/requirements.txt
```

### Run Web Game & Editor
```bash
bun run --watch server.ts
# Open http://localhost:3000
```

### Terminal CLI Game
```bash
bun run cli
# or specify level:
bun run cli --level 2
```

### Relate Python CLI (Verify & Inspect)
```bash
# Inspect the persistent store:
python tools/zoo_cli.py inspect data/zoo-escape.rl

# Verify solvability of any .cypher level or .rl store:
python tools/zoo_cli.py verify levels/level-01.cypher
python tools/zoo_cli.py verify data/zoo-escape.rl --level 1
```

## Testing & Verification (TDD / BDD)

We maintain comprehensive automated test suites across both JavaScript/Bun and Python/Pytest:

```bash
# Run all tests (JS + Python):
bun run test:all

# Run JavaScript/Bun unit & BDD tests (118 tests):
bun test

# Run Python Pytest persistence & campaign solvability tests (27 tests):
pytest -v
```

### Test Suite Highlights:
- **`tests/test_relate_persistence.py`**: Validates `data/zoo-escape.rl` file structure, `relate info` compatibility, `(:Level)` node catalog, `[:IN_LEVEL]` entity partitioning, and ACID commit/rollback guarantees.
- **`tests/test_campaign_solvability.py`**: BDD-style solvability verification proving all 7 levels solve to 100% squad freedom within verified 3-star Par, both from declarative `.cypher` seeds and from the persistent `.rl` database.
- **`test/bdd/campaign-levels.test.js`**: JavaScript BDD campaign test suite running inside Bun WASM.
- **`test/unit/`**: 15 test suites covering graph visualizer, action resolver, macro parser, edge cardinality, and UI components.
