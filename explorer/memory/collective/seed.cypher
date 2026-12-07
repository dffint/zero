// ============================================================================
// RELATE COLLECTIVE SWARM MEMORY: Monorepo Architecture Graph
// ============================================================================

MATCH (n) DETACH DELETE n;

// 1. Repository
CREATE (:Repository {
  name: "zero",
  title: "Zoo Agent Monorepo Suite: The RelateDB Trifecta",
  path: "/Users/dhxs/Daily/2026-12-07/zero"
});

// 2. Projects
CREATE (:Project {
  name: "zoo-web",
  role: "Browser & CLI Player",
  primaryArchetype: "SystemOfRecord",
  language: "JavaScript / TypeScript",
  runtime: "Bun / Vite / Browser",
  clientLibrary: "@relate/relate-wasm",
  transport: "In-Memory WebAssembly",
  totalQueries: 23,
  mutationQueries: 16,
  inspectionQueries: 7
});

CREATE (:Project {
  name: "dungeon",
  role: "3D Spatial World & Kernel",
  primaryArchetype: "ExecutableGraphEngine",
  language: "TypeScript",
  runtime: "Bun / Browser / Node",
  clientLibrary: "@relate/relate-wasm + WsGraphDriver",
  transport: "WASM / WebSocket Dual Engine",
  totalQueries: 18,
  mutationQueries: 9,
  inspectionQueries: 8
});

CREATE (:Project {
  name: "zoo-gen",
  role: "Cypher Compiler & Verifier",
  primaryArchetype: "Compiler & Projection",
  language: "Python",
  runtime: "Python 3.13 via uv",
  clientLibrary: "relate-db",
  transport: "Native C-Bindings",
  totalQueries: 64,
  mutationQueries: 4,
  inspectionQueries: 60
});

CREATE (:Project {
  name: "zoo-eval",
  role: "Cognitive Grader & Evolver",
  primaryArchetype: "AnalyticalGraph",
  language: "Go",
  runtime: "Golang 1.24+ Binary",
  clientLibrary: "relate CLI (os/exec)",
  transport: "Subprocess Pipeline",
  totalQueries: 24,
  mutationQueries: 1,
  inspectionQueries: 23
});

// 3. Architectural Roles
CREATE (:ArchitecturalRole {
  name: "SystemOfRecord",
  type: "SystemOfRecord",
  description: "Primary operational OLTP graph database tracking live entity state, inventory, and spatial transitions."
});

CREATE (:ArchitecturalRole {
  name: "Compiler & Projection",
  type: "Compiler & Projection",
  description: "Declarative Cypher level compiler and persistent .rl binary database emitter."
});

CREATE (:ArchitecturalRole {
  name: "AnalyticalGraph",
  type: "AnalyticalGraph",
  description: "Cognitive difficulty grader, MCTS state-space solver, and genetic puzzle evolver."
});

CREATE (:ArchitecturalRole {
  name: "ExecutableGraphEngine",
  type: "ExecutableGraphEngine",
  description: "Stores executable Cypher macros directly as graph nodes (:Macro {cypher: ...}) with an AI Agent WebSocket bridge."
});

// 4. Shared Artifacts
CREATE (:SharedArtifact {
  name: "zoo-escape.rl",
  path: "zoo-web/data/zoo-escape.rl",
  format: "Relate Binary Database (.rl)",
  description: "Compiled multi-level Relate database containing all 21+ campaign levels unified via [:IN_LEVEL] relationships."
});

CREATE (:SharedArtifact {
  name: "level-*.cypher",
  path: "zoo-web/levels/",
  format: "Declarative Cypher Scripts",
  description: "Canonical human-readable level definitions and procedurally generated puzzle mutations."
});

// 5. Domain Node Labels
CREATE (:NodeLabel { name: "Level" });
CREATE (:NodeLabel { name: "Zone" });
CREATE (:NodeLabel { name: "Animal" });
CREATE (:NodeLabel { name: "Item" });
CREATE (:NodeLabel { name: "Container" });
CREATE (:NodeLabel { name: "Hero" });
CREATE (:NodeLabel { name: "Entity" });
CREATE (:NodeLabel { name: "Macro" });
CREATE (:NodeLabel { name: "AnimalArchetype" });
CREATE (:NodeLabel { name: "Motif" });

// 6. Connect Repository to Projects
MATCH (repo:Repository {name: "zero"}), (p:Project)
CREATE (repo)-[:CONTAINS_PROJECT]->(p);

// 7. Connect Projects to Roles
MATCH (p:Project {name: "zoo-web"}), (r:ArchitecturalRole {type: "SystemOfRecord"})
CREATE (p)-[:SERVES_ROLE]->(r);

MATCH (p:Project {name: "dungeon"}), (r:ArchitecturalRole {type: "SystemOfRecord"})
CREATE (p)-[:SERVES_ROLE]->(r);

MATCH (p:Project {name: "dungeon"}), (r:ArchitecturalRole {type: "ExecutableGraphEngine"})
CREATE (p)-[:SERVES_ROLE]->(r);

MATCH (p:Project {name: "zoo-gen"}), (r:ArchitecturalRole {type: "Compiler & Projection"})
CREATE (p)-[:SERVES_ROLE]->(r);

MATCH (p:Project {name: "zoo-eval"}), (r:ArchitecturalRole {type: "AnalyticalGraph"})
CREATE (p)-[:SERVES_ROLE]->(r);

// 8. Connect Projects to Shared Artifacts
MATCH (p_gen:Project {name: "zoo-gen"}), (p_web:Project {name: "zoo-web"}), (p_eval:Project {name: "zoo-eval"}), (art_db:SharedArtifact {name: "zoo-escape.rl"}), (art_cypher:SharedArtifact {name: "level-*.cypher"})
CREATE (p_gen)-[:COMPILES_TO]->(art_db)
CREATE (art_db)-[:LOADED_BY]->(p_web)
CREATE (art_db)-[:EVALUATED_BY]->(p_eval)
CREATE (p_eval)-[:GENERATES_TO]->(art_cypher)
CREATE (art_cypher)-[:INGESTED_BY]->(p_gen);

// 9. Inter-Project Contracts
MATCH (p_gen:Project {name: "zoo-gen"}), (p_web:Project {name: "zoo-web"}), (p_eval:Project {name: "zoo-eval"}), (p_dungeon:Project {name: "dungeon"})
CREATE (p_gen)-[:PRODUCES_FOR { artifact: "zoo-escape.rl", contractHealth: "PERFECT_CONSENSUS" }]->(p_web)
CREATE (p_gen)-[:PRODUCES_FOR { artifact: "zoo-escape.rl", contractHealth: "PERFECT_CONSENSUS" }]->(p_eval)
CREATE (p_eval)-[:PRODUCES_FOR { artifact: "level-*.cypher", contractHealth: "PERFECT_CONSENSUS" }]->(p_gen)
CREATE (p_web)-[:ARCHITECTURAL_INSPIRATION]->(p_dungeon);

// 10. Connect Projects to Domain Node Labels
MATCH (p:Project {name: "zoo-gen"}), (l:NodeLabel)
WHERE l.name IN ["Level", "Zone", "Animal", "Item", "Container"]
CREATE (p)-[:CREATES_LABEL]->(l);

MATCH (p:Project {name: "zoo-web"}), (l:NodeLabel)
WHERE l.name IN ["Animal", "Zone", "Item", "Container"]
CREATE (p)-[:MUTATES_LABEL]->(l);

MATCH (p:Project {name: "zoo-eval"}), (l:NodeLabel)
WHERE l.name IN ["Level", "Zone", "AnimalArchetype", "Motif"]
CREATE (p)-[:QUERIES_LABEL]->(l);

MATCH (p:Project {name: "dungeon"}), (l:NodeLabel)
WHERE l.name IN ["Hero", "Zone", "Entity", "Macro"]
CREATE (p)-[:MUTATES_LABEL]->(l);
