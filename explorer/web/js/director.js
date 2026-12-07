export class DirectorController {
  constructor(graph3D, onSlideChange) {
    this.graph3D = graph3D;
    this.onSlideChange = onSlideChange;
    this.currentSlideIndex = 0;

    this.slides = [
      {
        id: 'intro',
        title: 'The Relate Polyglot Trifecta',
        category: 'Executive Architecture Overview',
        duration: '10,000 ft View',
        summary: 'A unified property graph database powering four distinct software engineering archetypes across Python, Go, and TypeScript.',
        bullets: [
          '**Zero-Daemon Architecture**: Relate runs embedded via WebAssembly in browser/Bun, via native C-bindings in Python, and via CLI subprocess in Go.',
          '**A Single Source of Truth**: All four services converge on identical node labels (`Zone`, `Animal`, `Item`, `Level`) and relationship semantics (`CONNECTS_TO`, `IN_ZONE`).',
          '**Cross-Language Contracts**: Python compiles binary `.rl` artifacts, Go evaluates cognitive difficulty, and TypeScript delivers real-time gameplay.'
        ],
        action: () => {
          this.graph3D.focusOverview();
        }
      },
      {
        id: 'pipeline',
        title: 'The Shared Artifact Pipeline',
        category: 'Dataflow & Artifact Contracts',
        duration: 'Compilation & Ingestion Flow',
        summary: 'How declarative Cypher scripts transform into binary property graph artifacts consumed seamlessly across language runtimes.',
        bullets: [
          '**Multi-Tenant Stamping**: `zoo-gen` takes 100+ separate level Cypher scripts and links them under `(:IN_LEVEL)` relationships into a single binary file.',
          '**Compiled Artifact**: The output `zoo-web/data/zoo-escape.rl` is a compacted, ACID-compliant file deployed directly into browser clients.',
          '**Parallel Ingestion**: Both `zoo-web` (via WASM) and `zoo-eval` (via Go CLI) ingest this identical binary file with 100% schema alignment.',
          '**Genetic Feedback Loop**: `zoo-eval` mutates subgraphs to synthesize new levels, exporting raw Cypher back into `zoo-web/levels/`.'
        ],
        action: () => {
          this.graph3D.focusPipeline();
        }
      },
      {
        id: 'archetypes',
        title: 'The Four Architectural Archetypes',
        category: 'Engineering Roles',
        duration: 'Design Archetypes',
        summary: 'How Relate is adapted to fulfill four distinct roles in modern distributed systems.',
        bullets: [
          '**System of Record (`zoo-web`)**: In-memory OLTP database where gameplay moves, item trades, and unlocks execute as live Cypher transactions.',
          '**Compiler & Materialized Projection (`zoo-gen`)**: Deterministic batch compiler verifying graph invariants and emitting compressed `.rl` binaries.',
          '**Analytical Graph (`zoo-eval`)**: High-throughput cognitive difficulty grading (Steps, Lookahead, Density, Branching) and state-space exploration.',
          '**Executable Graph Engine (`dungeon`)**: Meta-programming kernel storing executable Cypher code inside `:Macro` nodes with argument relationships.'
        ],
        action: () => {
          this.graph3D.setLayoutMode('archetype');
        }
      },
      {
        id: 'zoo-gen-deep',
        title: 'zoo-gen: Declarative Compiler & Invariant Engine',
        category: 'Service Deep Dive',
        duration: 'Python 3.13 / relate-db C-Bindings',
        summary: 'The deterministic level compilation factory and BFS solvability validator.',
        bullets: [
          '**Engine**: Uses native Python `relate-db` C-shared object bindings for maximum query throughput.',
          '**Invariant Verification**: Runs 60+ inspection queries verifying connectivity, reachability, and key-lock consistency before compiling.',
          '**BFS Solvability Engine**: Simulates hero state transitions in Cypher to guarantee all published levels are mathematically solvable.',
          '**MCP Server**: Exposes level generation, validation, and database compilation as tools to AI agents via the Model Context Protocol.'
        ],
        action: () => {
          this.graph3D.selectNode('zoo-gen');
        }
      },
      {
        id: 'zoo-eval-deep',
        title: 'zoo-eval: Cognitive Difficulty & Genetic Mutator',
        category: 'Service Deep Dive',
        duration: 'Go 1.24+ / CLI Pipeline',
        summary: 'High-performance 4D puzzle analysis and evolutionary algorithm in Golang.',
        bullets: [
          '**Subprocess Pipeline**: Uses Go `os/exec` in `pkg/relate/client.go` to pipe Cypher queries directly to the `relate` CLI binary.',
          '**4D Difficulty Vector**: Computes four orthogonal dimensions: Steps (solution depth), Lookahead (backtracking required), Density (distractor clutter), and Branching (choice factor).',
          '**Monte Carlo Tree Search (MCTS)**: Evaluates branching complexity of animal trading economies.',
          '**Genetic Cypher Evolver**: Mutates graph subgraphs (splicing zones, swapping items) to create optimized learning curves.'
        ],
        action: () => {
          this.graph3D.selectNode('zoo-eval');
        }
      },
      {
        id: 'zoo-web-deep',
        title: 'zoo-web: Zero-Daemon In-Browser OLTP',
        category: 'Service Deep Dive',
        duration: 'JavaScript / Vite / WebAssembly',
        summary: 'Full ACID property graph running 100% inside the browser with zero server latency.',
        bullets: [
          '**Client Runtime**: Powered by `@relate/relate-wasm` initialized lazily at `src/app.js:30`.',
          '**Gameplay Transactions**: Player movement, unlocks, and trades execute as Cypher `MATCH ... CREATE ... DELETE ...` queries directly in the client thread.',
          '**Instant Saves**: The entire world state is persisted simply by downloading the in-memory database as a `.rl` file.',
          '**Externalized Cypher**: Maintains 21 dedicated `.cypher` template files in `zoo-web/levels/`.'
        ],
        action: () => {
          this.graph3D.selectNode('zoo-web');
        }
      },
      {
        id: 'dungeon-deep',
        title: 'dungeon: In-Graph Macros & AI Agent Bridge',
        category: 'Service Deep Dive',
        duration: 'TypeScript / Three.js / WASM + WebSocket',
        summary: '3D spatial engine storing executable code in nodes and bridging external AI agents.',
        bullets: [
          '**Executable Macro Kernel**: Hero actions are stored directly as `:Macro {cypher: ...}` nodes linked to `:Arg` nodes (`:HAS_ARG`). Executing a hero action queries and executes the node\'s own Cypher.',
          '**AI Agent WebSocket Bridge**: `WsGraphDriver` exposes a real-time WebSocket protocol allowing external AI agents to query world state and execute moves.',
          '**Hybrid Driver**: Switches transparently between in-memory WASM and remote WebSocket servers.',
          '**Spatial Topology**: Bridges 3D Three.js coordinates with graph room connectivity.'
        ],
        action: () => {
          this.graph3D.selectNode('dungeon');
        }
      },
      {
        id: 'metrics-summary',
        title: 'Cypher Query Surface & Monorepo Health',
        category: 'Quantitative Analysis',
        duration: 'Repository Metrics',
        summary: '129 total Cypher call-sites across 4 projects with 100% contract consensus.',
        bullets: [
          '**Call-Site Distribution**: zoo-gen (64 sites), zoo-eval (24 sites), zoo-web (23 sites), dungeon (18 sites).',
          '**Query Types**: 98 graph inspections (76%), 30 state mutations (23%), 1 DDL schema creation (1%).',
          '**Contract Health**: PERFECT CONSENSUS across all 4 services. Zero schema drift or naming discrepancies detected.',
          '**The Swarm Memory**: The entire architecture has been verified and seeded into `explorer/memory/collective/collective_swarm.rl`.'
        ],
        action: () => {
          this.graph3D.focusOverview();
        }
      }
    ];
  }

  getCurrentSlide() {
    return this.slides[this.currentSlideIndex];
  }

  goToSlide(index) {
    if (index < 0 || index >= this.slides.length) return;
    this.currentSlideIndex = index;
    const slide = this.slides[this.currentSlideIndex];
    if (slide.action) {
      slide.action();
    }
    if (this.onSlideChange) {
      this.onSlideChange(slide, this.currentSlideIndex, this.slides.length);
    }
  }

  next() {
    if (this.currentSlideIndex < this.slides.length - 1) {
      this.goToSlide(this.currentSlideIndex + 1);
    }
  }

  prev() {
    if (this.currentSlideIndex > 0) {
      this.goToSlide(this.currentSlideIndex - 1);
    }
  }

  getSlidesList() {
    return this.slides;
  }
}
