# Zoo Agent Monorepo Suite: The RelateDB Trifecta

A decoupled, tri-runtime architecture combining a browser/WASM graph-puzzle game engine, a Python-based generative Cypher pipeline & MCP server, and a standalone Golang cognitive evaluation, RSI & evolution engine.

```
zoo-agent/
├── package.json               # Root monorepo workspace orchestrator
├── ARCHITECTURE-3D.md         # Comprehensive 3D visualization & domain-driven architecture specification
├── zoo-web/                   # CLIENT: Pure Bun/Vite Browser & Terminal Game (TypeScript)
│   ├── index.html
│   ├── package.json           # Zero Python/Go dependencies
│   ├── levels/                # Canonical source of campaign levels (level-*.cypher & .json)
│   ├── data/zoo-escape.rl     # Compiled persistent Relate database
│   ├── src/                   # Client game engine (TypeScript/Vite/Canvas)
│   └── test/                  # 118 Bun unit and BDD tests
├── zoo-gen/                   # AI & TOOLS: Pure Python Level Pipeline & MCP Engine
│   ├── pyproject.toml         # Python 3.10-3.13 configuration (uv)
│   ├── SKILL.md               # Agentic skill procedural knowledge
│   ├── src/zoogen/            # Core compiler, solver, reconstructor, CLI, and MCP server
│   └── tests/                 # 53 pytest unit and BDD tests
└── zoo-eval/                  # EVAL & RSI: Pure Golang Cognitive Grader, RSI & Evolver
    ├── go.mod                 # Standalone Go module (zero Node/Python dependencies)
    ├── cmd/zoo-eval/          # CLI tool (grade, rsi, compare, evolve)
    ├── pkg/grader/            # 4D cognitive difficulty explorer (S, L, D, C)
    ├── pkg/policy/            # Heuristic, MCTS, and :TacticPattern knowledge store
    ├── pkg/rsi/               # Curriculum splitting & recursive self-improvement
    └── pkg/evolve/            # Genetic level mutator & Cypher generator
```

---

## Separation of Concerns

- **`zoo-web` (Game)**:
  - Runtime: **Bun / Vite / Browser / Node CLI**
  - Scope: Visual viewport, terminal CLI player, level editor, audio, action resolver, and WASM/in-memory Relate client.
  - Dependencies: Zero Python/Go dependencies.

- **`zoo-gen` (Engine & Tooling)**:
  - Runtime: **Python 3.13 via `uv`**
  - Scope: Cypher level compilation, invariant verification, BFS solvability simulations, prompt deconstruction, persistent database compilation, and stateless MCP server.

- **`zoo-eval` (Evaluation & RSI)**:
  - Runtime: **Golang 1.24+ (Single Native Binary)**
  - Scope: 4-D cognitive difficulty grading, automated curriculum splitting (Train, Val, Holdout), Recursive Self-Improvement via `:TacticPattern` memory, Monte Carlo Tree Search (MCTS), and genetic level evolution.

---

## Quickstart & Root Scripts

Run all commands directly from the monorepo root:

| Command | Action |
| :--- | :--- |
| `bun run game:dev` | Start the Zoo Escape game dev server (`http://localhost:5173`) |
| `bun run game:cli` | Play Zoo Escape directly in the terminal via interactive CLI |
| `bun run game:test` | Run the 118 Zoo Escape unit and BDD tests |
| `bun run levels:verify` | Run `zoo-gen` verification over all campaign levels |
| `bun run levels:build-db` | Compile all `level-*.cypher` files into `zoo-web/data/zoo-escape.rl` |
| `bun run levels:inspect` | Inspect the compiled persistent `.rl` database |
| `bun run levels:test` | Run all 53 `zoo-gen` unit and BDD tests |
| `bun run eval:grade` | Grade all campaign levels by 4-D cognitive difficulty |
| `bun run eval:rsi` | Run the Recursive Self-Improvement benchmark on Holdout levels |
| `bun run eval:compare` | Run side-by-side benchmark: Random vs Heuristic vs MCTS vs MCTS+Tactics |
| `bun run eval:evolve` | Genetically evolve a level matching target difficulty score |
| `bun run eval:test` | Run all Go unit and BDD tests in `zoo-eval` |
| `bun run test:all` | **Run the complete monorepo test suite across TypeScript, Python, and Go** |

---

## Agent Integration

To launch the stateless MCP server for AI coding assistants:
```bash
uv run --directory zoo-gen zoo-gen mcp
```
See [SKILL.md](zoo-gen/SKILL.md) for full tool signatures and usage patterns.
