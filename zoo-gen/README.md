# zoo-gen

**Next-Generation Cypher Level Compiler, Verifier, Solver, & Stateless MCP Server for Zoo Escape**

`zoo-gen` is an independent, decoupled Python engine for generative level authoring, verification, and inspection. It provides:
1. **Direct Cypher Generation**: Prompts LLMs with few-shot clean Cypher examples with post-generation deterministic metadata injection (`--id <N>`, `--title <STR>`).
2. **In-Memory RelateDB Verification**: Executes generated levels in an ephemeral RelateDB session to verify syntax and structural graph invariants.
3. **BFS Solvability & Diagnostics**: Solves levels via graph simulation, calculates exact par moves, and produces actionable failure diagnostics.
4. **Symmetrical Compiler / Decompiler**:
   - `compile` (or `generate`): Natural language prompt $\rightarrow$ solvable `.cypher` level.
   - `decompile` (or `reconstruct`): `.cypher` level $\rightarrow$ natural language prompt specification.
5. **Persistent Store Compiler & Inspector**:
   - `build-db`: Compiles all campaign levels into a unified, consolidated Relate database (`data/zoo-escape.rl`).
   - `inspect`: Interrogates `.rl` databases, reporting level titles, par moves, and animal rosters.
6. **Stateless MCP Server (`zoo-gen mcp`)**:
   - Implements the MCP 2.x standard (`MCPServer`), providing functional zero-session-leakage tools for agents over stdio or HTTP.
   - Tools: `zoo_verify_level`, `zoo_compile_level`, `zoo_decompile_level`, `zoo_build_database`, `zoo_inspect_database`.

---

## Installation & Setup

Using [uv](https://docs.astral.sh/uv/):
```bash
cd zoo-gen
uv sync
```

---

## Symmetrical CLI Commands

### 1. Compile (Prompt $\rightarrow$ Cypher)
```bash
# Explicit subcommand
zoo-gen compile -i examples/prompts/01-easy-touch-tank.prompt.txt -o level-15.cypher --id 15 --title "The Rooftop Aviary"

# Auto-routing via -i / -o file extensions
zoo-gen -i prompt.txt -o level.cypher
```

### 2. Decompile (Cypher $\rightarrow$ Prompt)
```bash
# Explicit subcommand
zoo-gen decompile -i ../zoo-escape/levels/level-01.cypher -o level-01.prompt.txt

# Auto-routing via -i / -o file extensions
zoo-gen -i level-01.cypher -o prompt.txt
```

### 3. Verify (Invariants + Solvability)
```bash
# Verify a single level
zoo-gen verify ../zoo-escape/levels/level-01.cypher

# Verify an entire directory or glob
zoo-gen verify ../zoo-escape/levels
zoo-gen verify "../zoo-escape/levels/*.cypher"

# JSON output
zoo-gen verify ../zoo-escape/levels/level-01.cypher --json
```

### 4. Build Consolidated Relate Database
```bash
zoo-gen build-db --levels ../zoo-escape/levels --out ../zoo-escape/data/zoo-escape.rl
```

### 5. Inspect Persistent Relate Database
```bash
zoo-gen inspect ../zoo-escape/data/zoo-escape.rl
```

### 6. Stateless MCP Server
```bash
# Launch stdio MCP server for agentic IDEs and assistants
zoo-gen mcp
```

---

## Agentic Skill Integration

`zoo-gen` includes an agentic skill specification in [SKILL.md](SKILL.md).

---

## Running Tests

Run the full pytest suite (53 tests):
```bash
uv run pytest
```
