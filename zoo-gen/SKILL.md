---
name: zoo-level-engineering
description: Rules, invariants, and procedures for compiling, verifying, and generating solvable Zoo Escape campaign levels using zoo-gen.
---

# Zoo-Gen Level Engineering Skill

Use this skill when compiling, verifying, decompiling, or generating declarative Cypher levels for Zoo Escape.

## Core Capabilities
- **`zoo-gen compile`**: Generates a self-healing, solvable `.cypher` level from a natural language prompt.
- **`zoo-gen decompile`**: Reverse-engineers an existing `.cypher` level into a natural language prompt specification.
- **`zoo-gen verify`**: Formally checks Relate graph invariants and runs the BFS solver with step traces and reachability diagnostics.
- **`zoo-gen build-db`**: Compiles all `levels/level-*.cypher` into the persistent `data/zoo-escape.rl` database.
- **`zoo-gen inspect`**: Inspects all campaign levels, par moves, and animal rosters in a `.rl` store.
- **`zoo-gen mcp`**: Runs the stateless Model Context Protocol (MCP 2.x) server for agents (`zoo_compile_level`, `zoo_decompile_level`, `zoo_verify_level`, `zoo_grade_level`, `zoo_evolve_level`, `zoo_build_database`, `zoo_inspect_database`).
- **`zoo-eval grade`** (`zoo_grade_level`): Evaluates 4D cognitive difficulty (1.0-10.0 score, branching factor, coordination depth, deadlocks, chokepoints).
- **`zoo-eval generate`** (`zoo_evolve_level`): Evolves a level or synthesizes squads towards exact cognitive difficulty targets using database motifs (`zoo-seed.rl`).

## Schema & Invariant Rules
1. **Animal Traits**: Only use canonical traits: `['aquatic', 'climber', 'heavy', 'lockpick', 'standard', 'swimmer']`.
2. **Corridors**: Standard corridors must NOT have `trait: 'standard'`—leave `trait: ''` or omit it so both sides can traverse.
3. **Containers**: Always pair locks with appropriate keys and container themes:
   - `padlock` $\leftrightarrow$ `Chest` / `Locker` / `Cooler` $\leftrightarrow$ `Brass Key` / `Padlock Key`
   - `safe_dial` $\leftrightarrow$ `Wall Safe` / `Vault` $\leftrightarrow$ `Safe Key` / `Safe Combination`
   - `coin_slot` $\leftrightarrow$ `Vending Machine` $\leftrightarrow$ `Token` / `Gold Coin`
   - `pipe_valve` $\leftrightarrow$ `Drain Grate` / `Valve` $\leftrightarrow$ `Wrench` / `Valve Wheel`
4. **Reachability**: Any animal with unsatisfied cravings (`WANTS`) cannot act until fed. Keys must be placed in reachable zones or in containers that can be unlocked by mobile allies.
