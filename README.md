# ZERO (Zero Escape Realm Operator)

![ZERO Logo](diagrams/zero-logo.png)

Leveraging Relate for agentic research, graph-based human interfaces, and hybrid human-agent control systems.

## Use case

We create a Cypher-based agentic swarm explorer to examine the use of Relate in the evolution of an agentic escape ecosystem comprised of a Relate-based Zoo Escape game with a graph-based level creation and evaluation system, towards a swarm-first dungeon escape game with executable Cypher-based macro instructions embedded within the Relate graph. Bridging them together is the **Relate Multiverse Transpiler (`zoo2dungeon`)**, which proves that a single unified Relate Cypher graph schema seamlessly projects across dimensions—from a 2D tile canvas heist to a 3D isometric diorama, to a 3D first-person dungeon crawler floor solved autonomously by a WebSocket AI swarm. This "Relate all the way down" approach showcases Relate's fitness for use for agents, apps and people from the use of Relate in agentic swarms (**explorer**, **dungeon**, **zoo-eval**), web apps (**zoo-web**, **dungeon**), to command-line utilities and hybrid human-agent interfaces (**zoo-eval**, **zoo-gen**, **dungeon**).

## How it uses Relate

- **Mode:** Single file (`.rl`) + In-memory (`@relate/relate-wasm` / CLI)
- **Why this mode:** We leverage both modes across the full agent lifecycle:
  - **Single `.rl` binary file:** Provides a portable, zero-daemon single source of truth across diverse runtimes (compiled by Python `zoo-gen`, graded by Go `zoo-eval`, and directly queried by the `relate` CLI).
  - **In-memory WASM:** Enables zero-daemon serverless execution in the browser via `@relate/relate-wasm` (sub-20ms instant load, live ACID Cypher transactions on every player or agent move).
  - **In-graph Macros:** Stores executable Cypher queries directly as graph nodes (`:Macro {verb, cypher}`), allowing agents to execute and expand graph mutations from within the graph itself.
- **The graph models:** 
  - Dynamic multi-agent spatial world state (zones, locked passages, items, inventories, hero attributes).
  - Declarative level authoring topologies and solvable constraint paths.
  - Cross-dimensional ontology projection mapping 2D heist graphs to 3D spatial dungeon crawler floors.
  - Meta-system dependency models indexing the monorepo's architectural graph.

## Setup and run

Judges and evaluators can run ZERO via **Docker** (recommended for zero-friction setup with all runtimes and ports bundled) or natively on the **Host** with our unified 1-script setup. For automated benchmarking harnesses and autonomous agent evaluation protocols, see [**`AGENTS.md`**](AGENTS.md).

---

### Path 1: Docker (Recommended for Evaluators)

A multi-stage container bundling Bun, Python 3.12 (`uv`), Go 1.22, and the native Relate CLI binary with telemetry disabled.

#### Spin Up All Services in 1 Command:
```bash
docker compose up
```
*(Or standard docker build & run: `docker build -t zero . && docker run -p 3000:3000 -p 5173:5173 -p 8080:8080 zero`)*

This boots the container, runs the automated 4-step verification, and exposes all interactive frontends:
* 🏰 **Dungeon 3D Spatial Escape (Authoritative WebSocket + 3D UI):** [http://localhost:3000/](http://localhost:3000/)
* 🐾 **Zoo Escape (Client-side Relate WASM + 3D Diorama + Graph Studio):** [http://localhost:5173/](http://localhost:5173/)
* 🧠 **Architecture Explorer (Interactive 3D WebGL Presentation):** [http://localhost:8080/](http://localhost:8080/)

#### Standalone Container Commands:
```bash
# 1. Run 4-step monorepo verification (~2s: .rl check, WASM CLI, Go zoo-eval, Dungeon solve, Transpiler)
docker run --rm zero:latest demo

# 2. Run live WebSocket 3D dungeon multi-agent swarm solve
docker run --rm zero:latest dungeon-demo

# 3. Run entire test suite (317+ tests across TS, Py, Go)
docker run --rm zero:latest test
```

---

### Path 2: Native Host Setup (1-Script Quickstart)

**Prerequisites:** Bun (Node/TypeScript), Python 3.12+ (`uv`), Go 1.22+.

#### 1. Setup All Environments:
```bash
./setup.sh
# (or: bun run setup)
```
*Installs Bun workspace dependencies, syncs Python packages with `uv`, compiles the Go `zoo-eval` cognitive grader binary, and verifies/installs the Relate CLI (`https://relatedb.ai/install.sh`).*

#### 2. Run Instant Verification Demo (~2 seconds):
```bash
bun run demo
```
*Validates persistent `.rl` binary stores, in-memory WASM execution, Go 4D cognitive grading, and the full Multiverse Transpiler & AI Swarm solve.*

---

### Interactive Web Frontends & Swarm Tools (Host)

```bash
# 1. Zoo Escape (Client-side Relate WASM + 3D Diorama + Graph X-Ray)
bun run game:dev
# -> Open http://localhost:5173/

# 2. Dungeon Escape (3D Spatial Swarm over WebSockets)
# Option A: One-command automated WebSocket solve (auto-terminates on solve)
bun run dungeon-demo

# Option B: Live 3D Browser View (Two Terminals)
# Terminal 1: cd dungeon && bun server.ts --ws  -> Open http://localhost:3000/
# Terminal 2: cd dungeon && bun run swarm

# Option C: Direct In-Memory Relate WASM solve (zero-network, sub-50ms)
cd dungeon && bun run demo:direct

# 3. Multiverse Transpiler (Transpile 2D Zoo Level -> 3D Dungeon Floor & Solve with Swarm)
bun run zoo2dungeon zoo-web/levels/level-11.cypher --register
cd dungeon && bun scripts/run-ws-demo.ts --cypher public/dungeons/floor-zoo-11.cypher
# Or direct in-memory: cd dungeon && bun scripts/swarm-bot.ts --direct --cypher public/dungeons/floor-zoo-11.cypher --cypher --expand

# 4. Architecture Explorer Presentation
./explorer/bin/explorer serve
# -> Open http://localhost:8080/
```

### Full Test Suite (317+ Tests)
Run all unit and BDD suites across TypeScript, Python, and Go:
```bash
bun run test:all
```

For package-specific installation, testing, and CLI usage, see Appendices A-F below.

## Where the data lives

- `./zoo-web/data/zoo-escape.rl` (Multi-level binary database, compiled by `zoo-gen`)
- `./zoo-web/data/zoo-seed.rl` (Baseline level database)
- `./dungeon/public/kernels/kernels.rl` (Dungeon macro kernel store)
- `./dungeon/public/dungeons/floor-01.rl` (Floor 1 room graph)
- `./dungeon/public/dungeons/floor-03.rl` (Floor 3 room graph)
- `./explorer/memory/collective/collective_swarm.rl` (Explorer collective memory)

## Video

[![ZERO Demo Video](diagrams/cards/intro.png)](diagrams/video.mp4)

> 🎬 **Watch the 99-second Demo Video:** [**`diagrams/video.mp4` (Universal H.264/AAC)**](diagrams/video.mp4) 
> *A 99-second walkthrough of the complete agent lifecycle: Declarative Cypher compilation (`zoo-gen` + `zoo-eval`), zero-daemon in-browser OLTP (`zoo-web`), Multiverse Transpilation (`zoo2dungeon`), and 3D multi-agent spatial coordination with in-graph Cypher macros (`dungeon`).*

## Disclaimer

Disclaimer: LLMs were used extensively in the design and coding of this monorepo. Certain documentation may be influened or generated by the use of LLMs.

## Appendix A: explorer

#### Auto-generated presentation

```bash
./explorer/bin/explorer serve
```

See explorer/README.md for more detailed information.

![Diagram showing data flow](diagrams/zero-arch.webp)

An agentic swarm used Relate to analyze the project evolution across the four Relate subprojects.

```cypher
MATCH (p1:Project)-[r:PRODUCES_FOR]->(p2:Project)
RETURN p1.name AS producer, p2.name AS consumer, r.artifact AS artifact, r.mechanism AS delivery
```

| producer | consumer | artifact | delivery |
|---|---|---|---|
| explorer | explorer | explorer/memory/collective/collective_swarm.rl | Compiled Relate Database Artifact (.rl) |
| zoo-gen | zoo-web | zoo-web/data/zoo-escape.rl | Compiled Relate Database Artifact (.rl) |
| zoo-gen | zoo-eval | zoo-web/data/zoo-escape.rl | Compiled Relate Database Artifact (.rl) |
| zoo-eval | zoo-web | zoo-web/levels/level-*.cypher | Generated Cypher Level Files (.cypher) |
| zoo-web | dungeon | scripts/zoo2dungeon (Multiverse Transpiler) | Cypher-to-Cypher Spatial Compiler & Swarm Verifier |

Relate Architecture Explorer

## Appendix B: zoo-web

In-browser OLTP graph state store where gameplay mutations (movement, unlock, trading, escape) execute as live Cypher transactions directly within the client.

![Map for live game state](diagrams/zoo-web-map-2d.webp)

### Relate databases

* zoo-web/data/zoo-escape.rl
* zoo-web/data/zoo-seed.rl

### Run the development server and open http://localhost:5173/
```bash
cd zoo-web
bun run dev
```

![Relate graph for live game state](diagrams/zoo-web-graph-2d.webp)

### Example in-game query

```cypher
MATCH (from:Zone)-[r:CONNECTS_TO]->(to:Zone)
WHERE r.locked = true
RETURN from.name AS From, r.lockType AS LockType, to.name AS To;
```

```json
{
  "From": "Main Plaza",
  "LockType": "barter_gate_2",
  "To": "Touch Tank"
},
{
  "From": "Main Plaza",
  "LockType": "exit_gate",
  "To": "Service Exit"
}
```

### Winning the game

![Game is solved by mutating the graph](diagrams/zoo-web-escape.webp)

There are multiple ways to win or solve the game:

1. **Autonomous In-Browser REPL Solve (`:solve play`):**
   Open the in-browser Relate REPL (`🎮 REPL`) and type `:solve play` (or `:solve`). The client-side BFS graph solver explores the active Relate state space in ~1ms, computes the mathematically optimal sequence of 5 universal verbs (`TRAVERSE`, `TAKE`, `TRADE`, `UNLOCK`, `ESCAPE`), and sequentially animates the animal squad escaping live on the map while printing each executed Cypher statement.
   ```text
   :solve
   ⚡ Relate BFS Graph Solver:
     • Status: Solvable ✅
     • Optimal Par: 9 moves
     • States Explored: 26
     • Trace:
       1. TRAVERSE Milo -> Main Plaza
       2. TAKE Milo <- Keycard
       ...
   :solve play
   ▶️ Playing step 1/9: MATCH (a:Animal {name: 'Milo'}) ...
   ```

2. **Orthogonal 2D/3D Navigation & Level Studio:**
   - **Mode Switch (`[ 🗺️ Map | 🕸️ Graph ]`):** Seamlessly toggles between the playable heist map (`zoo-comms-panel`) and the live graph schema editor (`studio-drawer`).
   - **Dimension Switch (`[ 2D | 3D ]`):** Flips between flat 2D schematic canvases and spatial Three.js projections (Zoo Map $\leftrightarrow$ 3D Diorama, or Graph X-Ray $\leftrightarrow$ 3D Strata).
   - **Dynamic Solvability Verification:** Every edit in Level Studio triggers live background BFS solvability checks, displaying `✅ Solvable · <N> moves` or diagnostic deadlock errors, and protecting against saving broken levels.

3. **CLI Play & The "Zero-Day" Root Exploit:**
   There is also a `zoo-web/bin/zoo-cli.js` which may be played via the CLI. This is offered as proof that the game can be won through a series of graph mutations. Of course, it can be won with one query. (The same query also wins the level in the Relate WASM REPL in the web app.)

### Spoiler alert!

```bash
% bun zoo-web/bin/zoo-cli.js
...
zoo> MATCH (a:Animal) SET a.escaped = true;

[⚡ Cypher Executed]:
  MATCH (a:Animal) SET a.escaped = true
⚡ Mutation executed in 6.13ms.

╔═══════════════════════════════════════════════════════════════════════╗
║                      🚨 ZERO-DAY HEIST DETECTED 🚨                    ║
║                                                                       ║
║  You didn't break out of the zoo...                                   ║
║  YOU ESCAPED THE ENTIRE SIMULATION!                                   ║
║                                                                       ║
║  Moves: 1  |  Par: 9                                                  ║
║  Exploit: Direct Root Mutation on (:Animal {escaped: true})           ║
║  Rating: ⭐⭐⭐⭐⭐ [CYPHER ROOT ACCESS GRANTED]                     ║
║                                                                       ║
║  "Why pick locks when you have write access to the database?"         ║
╚═══════════════════════════════════════════════════════════════════════╝
```

## Appendix C: zoo-gen

Declarative Cypher level compiler, invariant verifier, BFS solvability simulator, persistent .rl database compiler, and Model Context Protocol (MCP) server.

See the zoo-gen/README.md and zoo-gen/SKILL.md for more advanced options including running the mcp-server.

### Install
```bash
cd zoo-gen
uv sync
```

### `zoo-gen compile` connecting to a local LLM on 11434 with the _modeltime_ model

This converts a prompt to Cypher.

```bash
% OLLAMA_HOST=192.168.0.21:11434 uv run zoo-gen compile \
  --model modeltime -i ./examples/prompts/01-easy-touch-tank.prompt.txt               
🔨 Compiling level using model 'modeltime'...
[Attempt 1/3] Querying model (temperature=0.0)...
  ✅ Solvable in 9 moves (explored 26 states)!
MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 4, title: 'Dual Gate Plaza', parMoves: 9}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false, emoji: '🐒'}),
  (inky:Animal {name: 'Inky', species: 'Octopus', trait: 'aquatic', escaped: false, emoji: '🐙'}),
  (keycard:Item {name: 'Keycard', emoji: '🪪', unlocks: 'security_gate'}),
  (enclosure:Zone {name: 'Primate Enclosure', isExit: false, emoji: '🌿'}),
  (tank:Zone {name: 'Touch Tank', isExit: false, emoji: '💧'}),
  (plaza:Zone {name: 'Main Plaza', isExit: false, emoji: '⛲'}),
  (exit:Zone {name: 'Service Exit', isExit: true, emoji: '🚪'}),
  (milo)-[:IN_ZONE]->(enclosure),
  (inky)-[:IN_ZONE]->(tank),
  (keycard)-[:IN_ZONE]->(plaza),
  (tank)-[:CONNECTS_TO {locked: false, trait: 'aquatic'}]->(plaza),
  (enclosure)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(plaza),
  (plaza)-[:CONNECTS_TO {locked: true, lockType: 'security_gate'}]->(exit);
```

### `zoo-gen decompile` for converting the Cypher back to prompt

``` bash
% uv run zoo-gen decompile examples/generated/test_level_01.cypher
Create a zoo escape level with:
- 4 rooms (one is Service Exit)
- 2 animals: Octopus, Monkey
- 2 locked gates
- 1 trait-restricted passages
- Target difficulty par: ~9 moves
```

### `zoo-gen build-db` for creating the zoo-web database

```bash
% uv run zoo-gen build-db
📦 Built persistent Relate database: ../zoo-web/data/zoo-escape.rl
...
```

## Appendix D: zoo-eval

```
% ./zoo-eval/bin/zoo-eval --help
zoo-eval: Cognitive Difficulty Grader & Procedural Level Generator

Usage:
  zoo-eval <command> [options]

Commands:
  grade     Grade levels by 4D cognitive difficulty, verify solvability & compute par
  generate  Synthesize a procedural level targeted at a specific cognitive difficulty

Run 'zoo-eval <command> -h' for command options.
```

Cognitive difficulty grader (4D S,L,D,C vector space), MCTS state space evaluator, and genetic Cypher puzzle generator querying level topology and archetype motifs.

### `zoo-eval grade` for grading levels
```bash
% ./zoo-eval/bin/zoo-eval grade ./zoo-web/data/zoo-escape.rl 
=======================================================================================================
Lvl   | Score | Solvable | Moves | States  | Deadlocks | Chokepoints | Title
------+-------+----------+-------+---------+-----------+-------------+--------------------------------
8     |   2.8 | ✓ YES    | 3     | 400     | 0         | 0           | Doghouse Import 8
1     |   3.2 | ✓ YES    | 9     | 26      | 1         | 2           | Level 1: The Touch Tank Heist
2     |   3.3 | ✓ YES    | 9     | 42      | 0         | 2           | Level 2: The Lockbox Infiltration
9     |   3.3 | ✓ YES    | 9     | 42      | 0         | 2           | Procedural Outpost
100   |   3.5 | ✓ YES    | 10    | 60      | 0         | 2           | Procedural Tier 3.5 Facility
5     |   3.7 | ✓ YES    | 12    | 58      | 0         | 2           | Level 5: Dual Valve Syndicate
12    |   4.0 | ✓ YES    | 12    | 241     | 1         | 1           | Level 12: Food Court Surprise
3     |   4.2 | ✓ YES    | 12    | 122     | 0         | 3           | Level 3: Food Court Barter
4     |   5.1 | ✓ YES    | 16    | 242     | 0         | 4           | Level 4: The Token Vending Machine
101   |   5.1 | ✓ YES    | 16    | 546     | 3         | 3           | Procedural Tier 5.1 Facility
103   |   5.5 | ✓ YES    | 17    | 1179    | 4         | 3           | Procedural Tier 5.7 Facility
14    |   5.7 | ✓ YES    | 18    | 607     | 14        | 4           | Level 14: Dual Valve Syndicate
13    |   5.8 | ✓ YES    | 20    | 496     | 0         | 4           | Level 13: Four-Way Barter Heist
7     |   6.3 | ✓ YES    | 21    | 4148    | 0         | 3           | Level 7: The Grand Zoo Breakout
11    |   6.4 | ✓ YES    | 21    | 6332    | 6         | 3           | Level 11: Peanuts for a Passport
102   |   6.8 | ✓ YES    | 22    | 12634   | 5         | 3           | Procedural Tier 6.8 Facility
6     |   6.9 | ✓ YES    | 22    | 9226    | 0         | 4           | Level 6: The Divided Enclosures
10    |   8.4 | ✓ YES    | 29    | 17217   | 31        | 8           | No holds barred
=======================================================================================================
```

### `zoo-eval generate` generated the level-10x series levels in zoo-web/levels/

```bash
./zoo-eval/bin/zoo-eval generate -seed-squad 4 -seed-db zoo-web/data/zoo-seed.rl \
                        -wants-chance 0.75 -target 6.8 -out zoo-web/levels/level-102.cypher
🌱 Initialized Squad 4 Seed with 4 animals from Catalog
🧬 Generating level towards Target Difficulty: 6.8 (Generations: 15, Pop: 6, Wants: 75%)...

🎉 Generation Completed in 3 generations!
    Final Score:     6.8 / 10.0 (Target: 6.8)
    Solvable:        true
    Optimal Moves:   22
    Reachable States:12634
    Chokepoints:     3

💾 Saved Cypher level to: zoo-web/levels/level-102.cypher                       
```

## Appendix E: dungeon

3D spatial dungeon engine storing hero state, room topology, and executable macro instructions directly inside graph nodes with a real-time AI Agent WebSocket bridge. The dungeon is played the same way as zoo-web. All party members must mutate the graph in order to escape.

### Biological Traits & In-Engine Lock System

The dungeon engine natively integrates hero biological traits with passage lock constraints:
- **Trait-Based Unlocking:** Heroes possessing specific traits can bypass matching locked doors without consuming or requiring a physical key:
  - `heavy` trait (e.g., Ellie the Elephant) smashes `heavy_grate` and `pipe_valve` passages.
  - `lockpick` trait (e.g., Bandit the Raccoon) bypasses `padlock`, `cage_lock`, and `safe_dial` doors.
- **Physical Key Unlocking:** Doors without a trait match require a hero carrying an item with matching `unlocks: <lockType>`.
- **Dual-Solver Parity:** Both the in-engine Cypher macro solver (`:solve` / `solveDungeon`) and the autonomous multi-agent WebSocket bots (`swarm-bot.ts`) incorporate trait awareness into their pathfinding and action prioritization.


### Server-side agentic Relate via WASM over websockets (`--ws`)

```bash
cd dungeon

# Option 1: 1-Command Automated WebSocket Demo (starts server, solves, cleanly exits):
bun run demo

# Option 2: Keep 3D server alive to explore in browser at http://localhost:3000/:
bun run demo:keep

# Option 3: Live 3D visual session with two terminals:
# Terminal 1: bun server.ts --ws    -> Open http://localhost:3000/
# Terminal 2: bun run swarm         -> Watch party move and mutate graph live

# Option 4: Direct in-memory Relate WASM solve (zero-network, sub-50ms):
bun run demo:direct
```

### Example use of live game meta-programming

Both humans and agents may take advantage of macros.

![Create a live in-game macro](diagrams/dungeon-live-macro.webp)

#### Defining a macro

```cypher
MATCH (p:KernelPack {name: 'core'})
MERGE (m:Macro {verb: ':nearby'})
  SET m.usage = ':nearby <heroId>',
      m.description = 'List all entities and heroes in the same zone as the specified hero',
      m.mode = 'CYPHER',
      m.cypher = 'MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone) MATCH (other)-[:IN_ZONE]->(z)
WHERE other <> h RETURN other.id AS id, other.name AS name, labels(other)[0] AS type'
MERGE (p)-[:CONTAINS]->(m)
MERGE (a:Arg {macro: ':nearby', pos: 0, name: 'heroId', kind: 'hero'})
MERGE (m)-[:HAS_ARG {pos: 0}]->(a);
```

#### Running the macro as hero :h0

```json
h0> :nearby
[
  {
    "id": "k0",
    "name": "Rusty Key",
    "type": "Entity"
  }
]
```

### Which player wants an item and where is the level exit

![Executing raw Cypher queries](diagrams/raw_cypher_queries.webp)

#### Who wants the item_potion?

```cypher
MATCH (h:Hero)-[:WANTS]->(:Entity {id: 'item_potion'}),
(h)-[:IN_ZONE]->(z:Zone) RETURN h.name AS name, z.id AS zone, z.name AS room;
```

```json
[
  {
    "name": "Aric",
    "zone": "z0",
    "room": "Entry Chamber"
  }
]
```

#### Where is the exit?

```cypher
MATCH (z:Zone {isExit: true}) RETURN z.id AS ExitID, z.name AS ExitName;
```

```json
[
  {
    "ExitID": "z9",
    "ExitName": "Exit Sanctum"
  }
]
```

Likewise, we could also define these with macros.

#### Who wants the potion?

```cypher
MATCH (p:KernelPack {name: 'core'}) MERGE (m:Macro {verb: ':wants'})
    SET m.usage = ':wants <itemId>',
    m.description = 'Find which heroes are interested in a specific item',
    m.mode = 'CYPHER',
    m.cypher = 'MATCH (h:Hero)-[:WANTS]->(i:Entity {id: $itemId}), (h)-[:IN_ZONE]->(z:Zone)
    RETURN h.name AS Hero, i.name AS Item, z.name AS Location'
    MERGE (p)-[:CONTAINS]->(m) MERGE (a:Arg {macro: ':wants', pos: 0, name: 'itemId', kind: 'item'})
    MERGE (m)-[:HAS_ARG {pos: 0}]->(a);
```

#### Where is the level exit?

```cypher
MATCH (p:KernelPack {name: 'dm'}) MERGE (m:Macro {verb: ':find_exit'})
SET m.usage = ':find_exit',
m.description = 'Locate the exit zone and check if any heroes have reached it',
m.mode = 'CYPHER',
m.cypher = 'MATCH (z:Zone {isExit: true}) OPTIONAL MATCH (h:Hero)-[:IN_ZONE]->(z)
RETURN z.name AS ExitRoom, z.biome AS Biome, collect(h.name) AS HeroesAtExit, count(h) > 0 AS LevelComplete'
MERGE (p)-[:CONTAINS]->(m);
```

### Headless server, agents, and REPL

Here we start a 7-room dungeon in one console, and an agentic swarm to solve it in another.

#### Running the server

```bash
% bun scripts/agent-server.ts --rooms 7 
Agent WS Microservice listening at ws://localhost:4000
[DEBUG] unlockExit called: {
  heroId: "h0",
  targetZoneId: "z6",
}
[DEBUG] unlockExit result: [
  {
    unlocked: 2,
  }
]
```

#### Running the swarm

```bash
% DUNGEON_WS_URL=ws://localhost:4000 bun scripts/swarm-bot.ts --cypher --expand

Launching swarm for [h0, h1] -> ws://localhost:4000 [Step delay: 650ms (0.65s)] [Mode: Cypher AST Expansion]
  [h1 ⚡ MACRO]: :take item_potion
    ↳ MATCH (h1), (i:Entity {id: 'item_potion'})-[r:IN_ZONE]->(:Zone) DELETE r CREATE (h1)-[:CARRIES]->(i)
  [h0 ⚡ MACRO]: :take k0
    ↳ MATCH (h0), (i:Entity {id: 'k0'})-[r:IN_ZONE]->(:Zone) DELETE r CREATE (h0)-[:CARRIES]->(i)
  [h1 ⚡ MACRO]: :move z1
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z1'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :move z0
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z0'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :trade item_potion h0
    ↳ MATCH (h1)-[:CARRIES]->(i {id: 'item_potion'}), (h1)-[:IN_ZONE]->(z)<-[:IN_ZONE]-(r {id: 'h0'}) CREATE (r)-[:CARRIES]->(i)
  [h0 ⚡ MACRO]: :move z1
    ↳ MATCH (h0)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z1'}) DELETE r CREATE (h0)-[:IN_ZONE]->(t) SET t.visited = true
  [h0 ⚡ MACRO]: :move z2
    ↳ MATCH (h0)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z2'}) DELETE r CREATE (h0)-[:IN_ZONE]->(t) SET t.visited = true
  [h0 ⚡ MACRO]: :move z3
    ↳ MATCH (h0)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z3'}) DELETE r CREATE (h0)-[:IN_ZONE]->(t) SET t.visited = true
  [h0 ⚡ MACRO]: :move z5
    ↳ MATCH (h0)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z5'}) DELETE r CREATE (h0)-[:IN_ZONE]->(t) SET t.visited = true
  [h0 ⚡ MACRO]: :unlock z6
    ↳ MATCH (h0)-[:IN_ZONE]->()-[e:CONNECTS_TO]-(t:Zone {id: 'z6'}), (h0)-[:CARRIES]->(k) SET e.locked = false DETACH DELETE k
  [h1 ⚡ MACRO]: :move z1
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z1'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h0 ⚡ MACRO]: :move z6
    ↳ MATCH (h0)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z6'}) DELETE r CREATE (h0)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :move z2
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z2'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :move z3
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z3'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :move z5
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z5'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
  [h1 ⚡ MACRO]: :move z6
    ↳ MATCH (h1)-[r:IN_ZONE]->(:Zone), (t:Zone {id: 'z6'}) DELETE r CREATE (h1)-[:IN_ZONE]->(t) SET t.visited = true
[h0] Escaped in 14 steps!
[h1] Escaped in 14 steps!
All swarm agents escaped!
```

Likewise, we can connect directly to the server via REPL and we can access the graph in the same way as agents.

#### Running the REPL

```
% DUNGEON_WS_URL=ws://localhost:4000 bun scripts/cypher-repl.ts
Connected to ws://localhost:4000 (active hero: h0). Type ':help' or raw Cypher.
h0> :help roster
List all heroes, HP, and current room locations
Mode: CYPHER

Cypher:
MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name
AS name, z.id AS zone, z.name AS room ORDER BY h.id

h0> :roster
[
  {
    "id": "h0",
    "name": "Aric",
    "zone": "z0",
    "room": "Entry Chamber"
  },
  {
    "id": "h1",
    "name": "Lyra",
    "zone": "z2",
    "room": "Crypt Room 2"
  }
]
```

### Winning the game

You will need to find the set of graph mutations that allow all party members to escape. Can it be solved in the same degenerate way as zoo-web?

![Game is solved by mutating the graph](diagrams/dungeon-escape.webp)

## Appendix F: zoo2dungeon (The Relate Multiverse Transpiler)

The **Relate Multiverse Transpiler** (`scripts/zoo2dungeon/`) is the architectural bridge demonstrating the power of Relate as a **Universal Graph Substrate**. Because game state, room topologies, and agent constraints are stored purely as Cypher graphs rather than hardcoded engine models, levels authored in declarative 2D formats can be transpiled directly into 3D first-person spatial dungeon floors and solved by autonomous AI swarms over WebSockets.

### Transpiler Architecture

The transpiler is a modular, standalone CLI pipeline located in [`scripts/zoo2dungeon/`](file:///Users/dhxs/Daily/2026-12-08/zero-final/scripts/zoo2dungeon/):

```
zoo-web Cypher Level (level-11.cypher)
                │
                ▼
      ┌───────────────────┐
      │     layout.ts     │  Force-directed 3D grid layout projector &
      │                   │  cardinal wall/doorway generator (N, S, E, W)
      └─────────┬─────────┘
                ▼
      ┌───────────────────┐
      │     mapper.ts     │  Ontology mapper: (:Animal) -> (:Hero),
      │                   │  (:Item) -> (:Entity), requirements -> [:WANTS]/[:BARTERS]
      └─────────┬─────────┘
                ▼
      ┌───────────────────┐
      │   validator.ts    │  Graph invariant checker (reachability, locks,
      │                   │  inventory consistency, Relate AST validity)
      └─────────┬─────────┘
                ▼
      ┌───────────────────┐
      │    compiler.ts    │  Emits optimized Relate Cypher statements
      └─────────┬─────────┘
                │
                ▼
dungeon Cypher Floor (floor-zoo-11.cypher)
```

1. **`layout.ts`**: Converts abstract topological graphs into discrete 3D Cartesian coordinates $(x, y)$ while assigning directional doorways and walls (`N`, `S`, `E`, `W`) to ensure physical 3D navigation.
2. **`mapper.ts`**: Translates gameplay ontologies:
   - Animals (`:Animal {name, trait, emoji}`) become Hero party members (`:Hero {id, name, role, trait, hp, maxHp}`) with matched dungeon archetypes and preserved biological traits (`heavy`, `lockpick`, `climber`, `aquatic`).
   - Door connections preserve lock types (`lockType`) and passage traits (`trait`) on `[:CONNECTS_TO]` edges.
   - Collectibles become physical dungeon artifacts (`:Entity:Item {unlocks}`).
   - Barter and trait dependencies become `:WANTS` and `:BARTERS` relationship graphs.
   - Enclosure zones become themed dungeon chambers (`:Zone {biome}`).
3. **`validator.ts`**: Verifies that every room is reachable, all required keys exist, and start/exit zones satisfy win condition invariants before code generation.
4. **`compiler.ts`**: Emits clean, deterministic Cypher statements ready for immediate ingestion by `@relate/relate-wasm` or the `relate` CLI.

### CLI Usage

```bash
# Transpile a Zoo level to a Dungeon floor and compile its binary .rl database:
bun run zoo2dungeon zoo-web/levels/level-11.cypher \
  --output dungeon/public/dungeons/floor-zoo-11.cypher \
  --register \
  --rl

# Query the compiled binary Relate store directly via the relate CLI:
relate --database dungeon/public/dungeons/floor-zoo-11.rl \
  -c "MATCH (h:Hero) RETURN h.name AS Hero, h.role AS Role, h.trait AS Trait;"

# Verify transpiled level with the autonomous multi-agent swarm:
bun test dungeon/tests/transpiled-level.test.ts

# Run the autonomous WebSocket swarm on the transpiled floor:
cd dungeon && bun scripts/run-ws-demo.ts --cypher public/dungeons/floor-zoo-11.cypher

# Or run direct in-memory solve without a server:
cd dungeon && bun scripts/swarm-bot.ts --direct --cypher public/dungeons/floor-zoo-11.cypher --cypher --expand
```

### Live Generation & Transpilation Demo

To demonstrate zero-to-execution live level compilation, [`demo/multiverse-transpiler.sh`](file:///Users/dhxs/Daily/2026-12-08/zero-final/demo/multiverse-transpiler.sh) compiles a prompt via local LLM, grades cognitive par in Go (`zoo-eval`), builds the `.rl` database, transpiles the graph to 3D with `--register --rl`, and queries both `.rl` stores side-by-side:

```bash
./demo/multiverse-transpiler.sh
```

### Cross-Engine Solvability Benchmark: Level 11 ("Peanuts for a Passport")

To demonstrate mathematical parity across runtimes, Level 11 was evaluated across three completely distinct execution engines:

| Engine / Subproject | Runtime | Solvability Model | Moves / Steps | Explored States | Cognitive Par | Execution Time |
|---|---|---|---|---|---|---|
| **`zoo-eval`** | Go 1.22 | Sequential MCTS / BFS | **21 moves** | **6,332 states** | 6.4 / 10.0 | ~28 ms |
| **`zoo-gen`** | Python 3.12 | Sequential BFS State Space | **21 moves** | **6,332 states** | 6.4 / 10.0 | ~195 ms |
| **`dungeon swarm`** | Bun / WebSockets | Concurrent 4-Agent Party | **8 steps** | Live Graph Swarm | Complete | ~45 ms |

#### Key Insights:
- **Mathematical Parity:** Both Go (`zoo-eval`) and Python (`zoo-gen`) explore the **exact same 6,332 reachable graph states** and arrive at the identical 21-move optimal sequential solution.
- **Concurrency Speedup (21 Moves $\to$ 8 Steps):** In `zoo-web`, a single player moves one animal at a time (sequential execution). In `dungeon`, all 4 heroes act concurrently over WebSockets: in a single step, multiple agents move, trade items, and unlock gates simultaneously, reducing 21 sequential moves to 8 synchronized party steps.
- **Relate All The Way Down:** A prompt compiled to Cypher by local LLMs in Python or generated procedurally in Go can be played in the browser via client-side WASM, transpiled across dimensions into 3D, and solved by autonomous agent swarms executing in-graph Cypher macros.
