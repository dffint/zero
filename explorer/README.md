# Relate Architecture Explorer: The Monorepo Trifecta

A generalizable multi-agent exploration suite, 3D WebGL visualization app, and CLI utility designed to analyze, map, and query how **Relate** (by Neo4j / `relatedb` / Cypher) is utilized across the 4-part monorepo: `zoo-web`, `dungeon`, `zoo-gen`, and `zoo-eval`.

---

## 🌟 The Core Finding: The Relate Tri-Runtime Substrate

The monorepo operates across three distinct programming runtimes that converge on a single embedded property graph database (**Relate v1.0.1**):

```
       ┌────────────────────────────────────────────────────────┐
       │                   RELATE CORE ENGINE                   │
       │     OpenCypher AST · ACID Storage · .rl Compacted      │
       └───────────────────────────┬────────────────────────────┘
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         │                         │                         │
         ▼                         ▼                         ▼
   Python 3.13                  Go 1.24+                JS / TS (Bun)
┌──────────────────┐      ┌──────────────────┐      ┌──────────────────┐
│     zoo-gen      │      │     zoo-eval     │      │ zoo-web, dungeon │
│ Compiler/Proofs  │      │ Cognitive Grader │      │ In-Browser OLTP  │
│ relate-db (C-SO) │      │ relate CLI Pipe  │      │ relate-wasm      │
└────────┬─────────┘      └────────┬─────────┘      └────────┬─────────┘
         │                         │                         │
         │ compiles .rl            │ grades .rl              │ executes .rl
         ▼                         ▼                         │
   zoo-escape.rl ──────────────────┴─────────────────────────┘
```

1. **Native C-Shared Object Bindings (`relate-db`) in Python (`zoo-gen`)**:
   Compiles 100+ declarative Cypher level scripts into a single compacted binary database (`zoo-escape.rl`), verifying graph invariants and proving solvability with BFS traversals.
2. **Local CLI Subprocess Pipeline (`relate`) in Go (`zoo-eval`)**:
   Grades level difficulty across a 4-dimensional vector space (Steps, Lookahead, Density, Branching) and runs genetic puzzle mutations using standard I/O pipes.
3. **In-Memory WebAssembly (`@relate/relate-wasm`) in Browser/Bun (`zoo-web` & `dungeon`)**:
   Runs complete ACID graph transactions directly inside client memory with **zero persistent server daemons**, and introduces in-graph code execution via `:Macro {cypher: ...}` nodes.

---

## 🚀 Quick Start

### 1. Launch Interactive 3D Presentation App
Start the local presentation server:
```bash
./explorer/bin/explorer serve --port 8080
```
Open **`http://localhost:8080`** in any modern web browser.
- **Left / Right Arrows / Space**: Step forward and backward through the guided architectural story.
- **Key 'C'**: Toggle the live Architectural Cypher REPL console.
- **Keys '1', '2', '3'**: Switch between Constellation, Pipeline Dataflow, and Archetype Cluster layouts.
- **Interactive Inspection**: Click on any project node or the central Relate core to open the detailed Inspector Drawer.

### 2. CLI Exploration Commands
The `explorer` CLI tool provides instant querying and terminal visualization:

```bash
# Check database health and audited project counts
./explorer/bin/explorer status

# Print cross-language architectural comparison matrix
./explorer/bin/explorer matrix

# View inter-project dataflow pipeline and contract health
./explorer/bin/explorer pipeline

# Run live Cypher queries directly against the collective swarm database
./explorer/bin/explorer query "MATCH (p:Project) RETURN p.name, p.language, p.primaryArchetype"

# Export vector architecture diagram to SVG
./explorer/bin/explorer export-svg -o ./explorer/data/architecture.svg
```

---

## 📊 Cross-Project Architectural Matrix

| Project | Runtime / Language | Architectural Archetype | Cypher Calls | Transport Mechanism |
| :--- | :--- | :--- | :--- | :--- |
| **`zoo-web`** | JS/TS (Bun / Vite / Browser) | `SystemOfRecord` | 23 (16M / 7I) | In-Memory WebAssembly (`@relate/relate-wasm`) |
| **`dungeon`** | TypeScript (Bun / Browser / Node) | `ExecutableGraphEngine` | 18 (9M / 8I / 1D) | WASM + WebSocket Dual Engine (`WsGraphDriver`) |
| **`zoo-gen`** | Python 3.13 (via `uv`) | `Compiler & MaterializedProjection` | 64 (4M / 60I) | Native C-Shared Object Bindings (`relate-db`) |
| **`zoo-eval`** | Go 1.24+ (Compiled Binary) | `AnalyticalGraph` | 24 (1M / 23I) | Subprocess Pipeline (`relate CLI os/exec`) |

**Total Monorepo Cypher Surface:** 129 call-sites (30 state mutations, 98 inspections, 1 DDL).

---

## 🔬 Architectural Innovations

1. **Multi-Tenant Level Stamping (`[:IN_LEVEL]`)**:
   `zoo-gen` takes isolated level scripts and unifies them into a multi-tenant graph under `(:Level)` anchor nodes, avoiding namespace collisions across 100+ campaigns.
2. **In-Graph Executable Code (`:Macro`)**:
   `dungeon` stores executable Cypher macros directly on `:Macro {cypher: ...}` nodes linked to `:Arg` nodes (`:HAS_ARG`), treating Relate as an executable code engine.
3. **AI Agent WebSocket Bridge**:
   `dungeon` features a bidirectional WebSocket driver allowing external autonomous agents to observe and interact with the game graph in real-time.
4. **Genetic Puzzle Mutation**:
   `zoo-eval` analyzes graph motif topology and performs genetic crossover/mutation operations directly in Cypher, outputting new puzzle levels.

---

## 📁 Repository Layout

```
explorer/
├── bin/
│   └── explorer                     # Executable CLI utility (Python stdlib)
├── data/
│   ├── architecture.svg             # Standalone vector diagram
│   ├── scouts/                      # Raw JSON reports from scout agents
│   │   ├── zoo-web.json
│   │   ├── dungeon.json
│   │   ├── zoo-gen.json
│   │   └── zoo-eval.json
│   └── synthesis/
│       └── metamodel.json           # Canonical consolidated metamodel
├── memory/
│   └── collective/
│       ├── collective_swarm.rl      # Active Relate v1.0.1 database
│       └── seed.cypher              # Declarative architectural seed script
├── prompts/
│   └── scout_recon_protocol.md      # 2-pass scouting protocol specification
├── schemas/
│   └── scout_report.schema.json     # Strict JSON Schema contract
└── web/                             # Standalone 3D Presentation Web App
    ├── index.html                   # Shell HUD with Director Stepper
    ├── css/styles.css               # Futuristic cyberpunk glassmorphism
    ├── js/
    │   ├── app.js                   # Main application coordinator
    │   ├── data.js                  # Embedded offline metamodel & snippets
    │   ├── director.js              # Presentation stepper & slide controller
    │   ├── graph3d.js               # Three.js 3D spatial scene & particles
    │   ├── inspector.js             # Detailed inspection drawer
    │   └── repl.js                  # Architectural Cypher query console
    └── vendor/                      # Offline Three.js & OrbitControls assets
```

---

## 🛡️ Boundary & Safety Guarantees
- **Non-Destructive**: All audited projects (`zoo-web`, `dungeon`, `zoo-gen`, `zoo-eval`) remain strictly untouched and read-only.
- **Swarmignore Recursion Barrier**: Protected by `./explorer/.swarmignore` to prevent autonomous agents from recursively indexing generated tools and caches.
- **Dogfooding Relate**: The entire architecture is stored inside `explorer/memory/collective/collective_swarm.rl`, enabling Cypher queries against the monorepo's own structural graph.
