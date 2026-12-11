# AGENTS.md — Automated Evaluation & Agent Integration Guide

Welcome, Evaluator / Automated Agent. This document outlines the headless execution protocols, deterministic test suites, architectural schemas, and graph invariants for **ZERO (Zero Escape Realm Operator)** — a Relate by Neo4j Hackathon submission (NODES 2026).

---

## ⚡ 1. Rapid Evaluation Quick Reference

For automated testing harnesses and autonomous evaluators, execute any of the following deterministic commands:

| Evaluation Objective | Native Host Command | Containerized Command (Docker) | Expected Exit | Duration |
|---|---|---|---|---|
| **Full 4-Step Verification Demo** | `bun run demo` | `docker run --rm zero:latest demo` | `0` | ~2.0s |
| **All Monorepo Test Suites (317+ tests)** | `bun run test:all` | `docker run --rm zero:latest test` | `0` | ~15s |
| **Dungeon WebSocket AI Swarm Solve** | `bun run dungeon-demo` | `docker run --rm zero:latest dungeon-demo` | `0` | ~8s |
| **Direct In-Memory Relate WASM Solve** | `cd dungeon && bun run demo:direct` | `docker run --rm zero:latest bun --cwd dungeon demo:direct` | `0` | <0.2s |
| **Multiverse Level Transpilation** | `bun run zoo2dungeon zoo-web/levels/level-11.cypher --register` | `docker run --rm zero:latest bun run zoo2dungeon zoo-web/levels/level-11.cypher --register` | `0` | <0.5s |

> [!NOTE]
> All automated commands run 100% headless and self-terminating with strict Unix exit code `0` on success. No interactive prompts or manual keystrokes are required.

---

## 🏗️ 2. Subsystem Architecture Map

```
zero-final/
├── setup.sh                 # Unified installer (Bun, uv Python, Go build, Relate CLI)
├── Dockerfile               # Multi-stage container (Bun, Python 3.12, Go 1.22, Relate v1.6.0)
├── docker-compose.yml       # 1-command service boot (ports 3000, 5173, 8080)
├── docker-entrypoint.sh     # Headless subcommand router & multi-server supervisor
├── scripts/
│   ├── demo.ts              # Automated 4-step end-to-end verification harness
│   └── zoo2dungeon/         # Relate Multiverse Transpiler (2D Heist -> 3D Dungeon)
├── zoo-web/                 # Client-side Relate WASM, 3D Diorama & Live Cypher Console
│   ├── data/zoo-escape.rl   # Multi-level precompiled binary Relate database
│   ├── src/db/              # In-memory @relate/relate-wasm client adapter
│   └── test/                # 202 Unit & BDD tests (Bun test runner)
├── dungeon/                 # 3D Spatial First-Person Dungeon with In-Graph Macros
│   ├── server.ts            # Authoritative WebSocket & static asset server (Port 3000)
│   ├── scripts/swarm-bot.ts # Autonomous multi-agent swarm solver (WebSockets & WASM)
│   ├── public/kernels/      # In-graph Cypher macros (:Macro nodes stored in kernels.rl)
│   ├── public/dungeons/     # Precompiled .rl binary floors & .cypher seed files
│   └── tests/               # 60 Unit & multi-agent swarm tests (Bun test runner)
├── zoo-eval/                # Go 1.22+ Cognitive Difficulty Grader & Graph Solvability
│   ├── bin/zoo-eval         # Compiled Go binary
│   └── pkg/relate/          # Relate CLI & binary store JSON driver
├── zoo-gen/                 # Python 3.12+ (uv) Declarative Level Generator & Compiler
│   └── tests/               # 55 Unit tests verifying level solvability and invariants
└── explorer/                # Interactive 3D WebGL Monorepo Architecture Presentation
    └── bin/explorer         # Python CLI & standalone HTTP presentation server (Port 8080)
```

---

## 🧪 3. Headless Test Suite Specifications

The monorepo maintains **317+ passing automated tests** across four distinct runtimes:

```bash
# Run all suites concurrently across all languages:
bun run test:all
```

### Breakdown of Individual Test Harnesses:
1. **Frontend & In-Memory WASM (`zoo-web`):**
   ```bash
   cd zoo-web && bun test
   ```
   * *Scope:* 202 tests across 27 test suites. Validates Cypher mutations, 3D diorama projections, A* conduit routing, barter state machines, and BDD campaign solvability (Levels 1–7).
2. **Procedural Level Generation (`zoo-gen`):**
   ```bash
   uv run --directory zoo-gen python -m pytest
   ```
   * *Scope:* 55 unit tests. Validates persistence compilers, schema invariants, species traits, and deadlock absence.
3. **Cognitive Grader (`zoo-eval`):**
   ```bash
   cd zoo-eval && go test -p 1 ./...
   ```
   * *Scope:* Comprehensive Go tests across `pkg/relate` and `pkg/generate`. Validates state-space breadth search, chokepoint identification, and 4D difficulty scoring metrics.
4. **Authoritative 3D Dungeon & AI Swarm (`dungeon`):**
   ```bash
   cd dungeon && bun test
   ```
   * *Scope:* 60 tests across 22 test suites. Validates Three.js entity scaling, procedural biomes, compass rotation, WebSocket `AgentBridge` protocol, and autonomous swarm puzzle-solving across multiple floors.

---

## 📊 4. Core Graph Invariants & OpenCypher Schema

### Node Entity Labels
* `:Zone` — Spatial chamber/room. Properties: `id` (e.g. `'z0'`), `name`, `isExit` (boolean), `visited` (boolean).
* `:Animal` / `:Hero` — Mobile autonomous agent. Properties: `id`, `name`, `species`, `trait` (e.g. `'climber'`, `'aquatic'`, `'heavy'`).
* `:Item` / `:Entity` — Collectible or tradeable object. Properties: `id`, `name`, `kind` (`'key'`, `'food'`, `'potion'`, `'keycard'`).
* `:Macro` — **In-graph executable Cypher instruction** (stored in `kernels.rl`). Properties: `verb` (`'move'`, `'take'`, `'unlock'`, `'trade'`), `cypher` (executable OpenCypher mutation template).

### Relationship Contracts
* `(:Hero)-[:IN_ZONE]->(:Zone)` — Strict cardinality: exactly 1 per mobile hero. Mutated upon traversal.
* `(:Zone)-[:CONNECTS_TO {locked: boolean, traitRequired?: string}]->(:Zone)` — Bidirectional passage.
* `(:Hero)-[:CARRIES]->(:Item)` — Exclusive inventory ownership. Mutated via trade or take.
* `(:Hero)-[:WANTS]->(:Item)` — Barter contract; triggers alliance and gate unlock when fulfilled.

---

## 🌐 5. Web Service Endpoints & Health Checks

When running `docker compose up` or native local development servers:

* **Port 3000 — 3D Spatial Dungeon:**
  * Health / HTTP: `curl -sI http://localhost:3000/` (Expect HTTP 200)
  * WebSocket Protocol: `ws://localhost:3000/ws` (Accepts `AgentBridge` JSON envelopes: `{"action": "GET_STATE"}`, `{"action": "EXEC", "cypher": "..."}`)
* **Port 5173 — Zoo Escape Web Client:**
  * Health / HTTP: `curl -sI http://localhost:5173/` (Expect HTTP 200)
* **Port 8080 — Architecture Explorer:**
  * Health / HTTP: `curl -sI http://localhost:8080/` (Expect HTTP 200)

---

## 🛡️ 6. Zero-Cloud / Offline Determinism Guarantees

* **Zero Daemon:** No Neo4j server instance, Docker daemon (if running on host), or background databases are needed. Relate runs directly via in-memory WebAssembly (`@relate/relate-wasm`) or local embedded binary files (`.rl`).
* **Zero Network Dependency for Solvers:** Both `bun run demo` and `bun run demo:direct` execute completely offline without outbound internet traffic.
* **Telemetry Disabled:** All CLI invocations explicitly disable telemetry notices (`relate telemetry off`), ensuring stdout streams remain pure JSON.
