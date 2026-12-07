// Metamodel and Scout Data for Offline Explorer
export const METAMODEL = {
  "repository": {
    "name": "zero",
    "root": "/Users/dhxs/Daily/2026-12-07/zero",
    "suiteTitle": "Zoo Agent Monorepo Suite: The RelateDB Trifecta"
  },
  "projects": [
    {
      "name": "zoo-web",
      "path": "zoo-web",
      "color": "#f59e0b", // Amber/Gold for Web/JS
      "primaryLanguage": "JavaScript / TypeScript",
      "runtime": "Bun / Vite / Browser",
      "graphClient": {
        "library": "@relate/relate-wasm",
        "engine": "Relate v1.0.1",
        "initLocation": "src/app.js:30",
        "lifecycle": "LazyInit (Browser in-memory instance)",
        "transport": "In-Memory WebAssembly"
      },
      "architecturalArchetype": {
        "primary": "SystemOfRecord",
        "secondary": "InteractiveREPL",
        "summary": "In-browser OLTP graph state store where gameplay mutations (movement, unlock, trading, escape) execute as live Cypher transactions directly within the client."
      },
      "queryMetrics": {
        "totalCallSites": 23,
        "mutationCount": 16,
        "inspectionCount": 7,
        "ddlCount": 0,
        "externalCypherFiles": 21
      },
      "domainScope": {
        "labels": ["Animal", "Zone", "Item", "Container", "Guard", "Level", "Goal", "Obstacle"],
        "relationships": ["IN_ZONE", "CARRIES", "WANTS", "CONNECTS_TO", "ALLIED_WITH", "GUARDS", "BLOCKS"]
      },
      "keySnippets": [
        {
          "name": "Gameplay Item Trade Transaction",
          "cypher": "MATCH (a:Animal {id: $animalId})-[w:WANTS]->(i:Item {id: $itemId})\nMATCH (h:Hero)-[c:CARRIES]->(i)\nDELETE w, c\nCREATE (a)-[:CARRIES]->(i)\nCREATE (a)-[:ALLIED_WITH]->(h)\nRETURN a.name AS ally, i.name AS givenItem"
        },
        {
          "name": "Zone Adjacency & Navigation",
          "cypher": "MATCH (current:Zone {id: $zoneId})-[:CONNECTS_TO]->(target:Zone)\nOPTIONAL MATCH (g:Guard)-[:GUARDS]->(target)\nRETURN target.id AS id, target.name AS name, count(g) > 0 AS isGuarded"
        }
      ]
    },
    {
      "name": "dungeon",
      "path": "dungeon",
      "color": "#a855f7", // Purple for Dungeon/3D
      "primaryLanguage": "TypeScript",
      "runtime": "Bun / Browser / Node",
      "graphClient": {
        "library": "@relate/relate-wasm + WsGraphDriver",
        "engine": "Relate v1.0.1",
        "initLocation": "src/db/relate-driver.ts:14 & src/db/ws-driver.ts:32",
        "lifecycle": "Custom Singleton + Dual-Engine Fallback",
        "transport": "In-Memory WASM / WebSocket Dual Engine"
      },
      "architecturalArchetype": {
        "primary": "SystemOfRecord",
        "secondary": "ExecutableGraphEngine",
        "summary": "3D spatial dungeon engine storing hero state, room topology, and executable macro instructions directly inside graph nodes (:Macro {cypher: ...}) with a real-time AI Agent WebSocket bridge."
      },
      "queryMetrics": {
        "totalCallSites": 18,
        "mutationCount": 9,
        "inspectionCount": 8,
        "ddlCount": 1,
        "externalCypherFiles": 15
      },
      "domainScope": {
        "labels": ["Hero", "Zone", "Entity", "KernelPack", "Macro", "Arg", "Door", "Loot"],
        "relationships": ["IN_ZONE", "CONNECTS_TO", "WANTS", "CARRIES", "CONTAINS", "HAS_ARG", "OPENS"]
      },
      "keySnippets": [
        {
          "name": "In-Graph Macro Node Definition",
          "cypher": "CREATE (m:Macro {\n  id: 'unlock_gate',\n  name: 'Unlock Zone Gate',\n  cypher: 'MATCH (h:Hero)-[c:CARRIES]->(k:Item {type: \"key\"}) MATCH (d:Door {zoneId: $zoneId}) SET d.locked = false RETURN d.name'\n})\nCREATE (a:Arg {name: 'zoneId', type: 'string'})\nCREATE (m)-[:HAS_ARG]->(a)"
        },
        {
          "name": "Agent Action Dispatch via Macro Execution",
          "cypher": "MATCH (m:Macro {id: $macroId})-[:HAS_ARG]->(a:Arg)\nRETURN m.cypher AS queryTemplate, collect(a.name) AS requiredArgs"
        }
      ]
    },
    {
      "name": "zoo-gen",
      "path": "zoo-gen",
      "color": "#3b82f6", // Blue for Python Compiler
      "primaryLanguage": "Python (3.13 via uv)",
      "runtime": "Native Python Process & CLI",
      "graphClient": {
        "library": "relate-db",
        "engine": "Relate C-Bindings",
        "initLocation": "src/zoogen/core/relate_engine.py:9",
        "lifecycle": "PerRequestEphemeral Engine Context",
        "transport": "Native C-Shared Object Bindings"
      },
      "architecturalArchetype": {
        "primary": "Compiler & MaterializedProjection",
        "secondary": "AnalyticalGraph",
        "summary": "Declarative Cypher level compiler, invariant verifier, BFS solvability simulator, persistent .rl database compiler, and Model Context Protocol (MCP) server."
      },
      "queryMetrics": {
        "totalCallSites": 64,
        "mutationCount": 4,
        "inspectionCount": 60,
        "ddlCount": 0,
        "externalCypherFiles": 13
      },
      "domainScope": {
        "labels": ["Level", "Animal", "Zone", "Item", "Container", "Rule", "Condition"],
        "relationships": ["IN_LEVEL", "IN_ZONE", "CARRIES", "WANTS", "CONNECTS_TO", "REQUIRES"]
      },
      "keySnippets": [
        {
          "name": "Multi-Tenant Level Stamping",
          "cypher": "MATCH (n) WHERE NOT (n)-[:IN_LEVEL]->(:Level)\nMATCH (lvl:Level {id: $levelId})\nCREATE (n)-[:IN_LEVEL]->(lvl)"
        },
        {
          "name": "BFS Solvability Invariant Verification",
          "cypher": "MATCH path = (start:Zone {isStart: true})-[:CONNECTS_TO*1..10]->(exit:Zone {isExit: true})\nWHERE ALL(z IN nodes(path) WHERE z.unlocked = true OR EXISTS((:Hero)-[:CARRIES]->(:Key {target: z.id})))\nRETURN count(path) > 0 AS isSolvable"
        }
      ]
    },
    {
      "name": "zoo-eval",
      "path": "zoo-eval",
      "color": "#06b6d4", // Cyan for Go Analytical Evaluator
      "primaryLanguage": "Go (1.24+)",
      "runtime": "Golang Compiled Native Binary",
      "graphClient": {
        "library": "relate CLI (os/exec)",
        "engine": "Relate v1.0.1 Subprocess",
        "initLocation": "pkg/relate/client.go:26",
        "lifecycle": "PerRequestEphemeral Subprocess Pipe",
        "transport": "Local OS Standard I/O CLI Pipeline"
      },
      "architecturalArchetype": {
        "primary": "AnalyticalGraph",
        "secondary": "GeneticEvolver",
        "summary": "Cognitive difficulty grader (4D S,L,D,C vector space), MCTS state space evaluator, and genetic Cypher puzzle generator querying level topology and archetype motifs."
      },
      "queryMetrics": {
        "totalCallSites": 24,
        "mutationCount": 1,
        "inspectionCount": 23,
        "ddlCount": 0,
        "externalCypherFiles": 0
      },
      "domainScope": {
        "labels": ["Level", "Zone", "Animal", "Item", "Container", "AnimalArchetype", "ContainerArchetype", "ZoneTheme", "Motif"],
        "relationships": ["IN_LEVEL", "IN_ZONE", "WANTS", "CARRIES", "CONNECTS_TO", "EXEMPLIFIES"]
      },
      "keySnippets": [
        {
          "name": "4D Difficulty Metrics Extraction",
          "cypher": "MATCH (l:Level {id: $levelId})\nMATCH (z:Zone)-[:IN_LEVEL]->(l)\nOPTIONAL MATCH (z)-[c:CONNECTS_TO]->(:Zone)\nOPTIONAL MATCH (a:Animal)-[:IN_LEVEL]->(l)-[:WANTS]->(i:Item)\nRETURN count(DISTINCT z) AS zoneCount,\n       count(c) AS edgeCount,\n       count(DISTINCT a) AS animalCount,\n       toFloat(count(c)) / count(DISTINCT z) AS branchingFactor"
        },
        {
          "name": "Genetic Mutation Subgraph Substitution",
          "cypher": "MATCH (z:Zone {id: $targetZone})-[:IN_LEVEL]->(l:Level {id: $levelId})\nCREATE (newZ:Zone {id: $newZoneId, name: $theme, difficulty: $diff})\nCREATE (newZ)-[:IN_LEVEL]->(l)\nCREATE (z)-[:CONNECTS_TO]->(newZ)"
        }
      ]
    }
  ],
  "interProjectContracts": [
    {
      "id": "contract-gen-to-web",
      "producer": "zoo-gen",
      "consumer": "zoo-web",
      "mechanism": "Compiled Relate Database Artifact (.rl)",
      "artifact": "zoo-web/data/zoo-escape.rl",
      "flowType": "materialized_db",
      "sharedLabels": ["Level", "Zone", "Animal", "Item", "Container"],
      "sharedRelationships": ["IN_LEVEL", "IN_ZONE", "CARRIES", "WANTS", "CONNECTS_TO"],
      "contractHealth": "PERFECT_CONSENSUS",
      "details": "zoo-gen compiles 100+ level cypher scripts into a single static zoo-escape.rl database with [:IN_LEVEL] index tags, which zoo-web mounts directly via WebAssembly."
    },
    {
      "id": "contract-gen-to-eval",
      "producer": "zoo-gen",
      "consumer": "zoo-eval",
      "mechanism": "Compiled Relate Database Artifact (.rl)",
      "artifact": "zoo-web/data/zoo-escape.rl",
      "flowType": "materialized_db",
      "sharedLabels": ["Level", "Zone", "Animal", "Item", "Container"],
      "sharedRelationships": ["IN_LEVEL", "IN_ZONE", "CARRIES", "WANTS", "CONNECTS_TO"],
      "contractHealth": "PERFECT_CONSENSUS",
      "details": "zoo-eval runs automated cognitive difficulty grading against the compiled zoo-escape.rl file produced by zoo-gen."
    },
    {
      "id": "contract-eval-to-web",
      "producer": "zoo-eval",
      "consumer": "zoo-web",
      "mechanism": "Generated Cypher Level Files (.cypher)",
      "artifact": "zoo-web/levels/level-*.cypher",
      "flowType": "cypher_scripts",
      "sharedLabels": ["Level", "Zone", "Animal", "Item", "Container"],
      "sharedRelationships": ["IN_ZONE", "CARRIES", "WANTS", "CONNECTS_TO"],
      "contractHealth": "PERFECT_CONSENSUS",
      "details": "zoo-eval's genetic puzzle mutator synthesizes new high-cognitive-depth puzzle levels and saves them as raw Cypher scripts for zoo-web."
    },
    {
      "id": "contract-web-to-dungeon",
      "producer": "zoo-web",
      "consumer": "dungeon",
      "mechanism": "Architectural Predecessor & Engine Sharing",
      "artifact": "Shared @relate/relate-wasm + Three.js Paradigm",
      "flowType": "code_architecture",
      "sharedLabels": ["Zone"],
      "sharedRelationships": ["CONNECTS_TO", "IN_ZONE", "WANTS", "CARRIES"],
      "contractHealth": "DOMAIN_SPECIALIZATION",
      "details": "dungeon inherited the in-memory WASM graph engine from zoo-web and evolved it into a 3D isometric dungeon with in-graph :Macro execution."
    }
  ],
  "architecturalRoles": [
    {
      "name": "SystemOfRecord",
      "color": "#10b981",
      "description": "Primary OLTP source-of-truth for entity position, inventory, and world state mutations."
    },
    {
      "name": "Compiler & MaterializedProjection",
      "color": "#6366f1",
      "description": "Deterministic compilation of multiple declarative scripts into a persistent binary Relate (.rl) database."
    },
    {
      "name": "AnalyticalGraph",
      "color": "#ec4899",
      "description": "Offline or batched graph topology analysis, 4D difficulty grading, and state-space exploration."
    },
    {
      "name": "ExecutableGraphEngine",
      "color": "#8b5cf6",
      "description": "Meta-programming engine storing executable Cypher code directly in graph nodes with argument schemas."
    }
  ],
  "architecturalInnovations": [
    {
      "title": "Decoupled Tri-Runtime Pipeline",
      "badge": "Polyglot Architecture",
      "description": "Python compiles and verifies the graph database, Go evaluates and evolves it, and TypeScript/Browser executes it in WebAssembly without a running server daemon.",
      "impact": "Zero deployment friction: the entire stack runs client-side or CLI-side with no persistent background database daemon required."
    },
    {
      "title": "Multi-Tenant Level Compilation via [:IN_LEVEL]",
      "badge": "Graph Multi-Tenancy",
      "description": "zoo-gen takes loose independent level Cypher scripts and compiles them into a single monolithic .rl database by injecting (:IN_LEVEL) edges, allowing 100+ levels to coexist in one graph.",
      "impact": "Single-binary delivery of all campaigns with zero namespace collisions."
    },
    {
      "title": "Executable Code Inside Graph Nodes (:Macro)",
      "badge": "Meta-Programming",
      "description": "dungeon stores executable Cypher macros directly as properties on (:Macro {cypher: ...}) nodes with argument relationships (:HAS_ARG), turning Relate into a code-execution kernel.",
      "impact": "Game mechanics and AI agent skills can be authored, queried, and verified dynamically at runtime."
    },
    {
      "title": "AI Agent WebSocket Bridge",
      "badge": "Autonomous Agents",
      "description": "dungeon provides an AgentBridge that allows external AI agents to query and mutate the game graph in real-time over WebSockets.",
      "impact": "Decouples game rendering from agent decision-making."
    }
  ]
};
