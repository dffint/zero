// src/app.js
import { RelateClient } from "./worker/relate-client.js";
import "./components/zoo-viewport.js";
import "./components/graph-visualizer.js";
import "./components/graph-visualizer-3d.js";
import "./components/zoo-viewport-3d.js";
import "./components/studio-drawer.js";
import "./components/zoo-hud-bar.js";
import "./components/zoo-comms-panel.js";
import "./components/zoo-victory-modal.js";
import "./components/zoo-cypher-console.js";
import { serializeGraphToLevel, downloadLevelCypher } from "./levels/level-io.js";
import { CypherMutations } from "./cypher/mutations.js";
import { HeistSession } from "./core/heist-session.js";

// DOM Elements
const zooMap = document.getElementById("zooMap");
const zooMap3d = document.getElementById("zooMap3d");
const visualizer = document.getElementById("visualizer");
const visualizer3d = document.getElementById("visualizer3d");
const studioDrawer = document.getElementById("studioDrawer");
const hud = document.getElementById("hud");
const commsPanel = document.getElementById("commsPanel");
const victoryModal = document.getElementById("victoryModal");
const cypherConsole = document.getElementById("cypherConsole");
const btnReplToggle = document.getElementById("btnReplToggle");
const btnModeMap = document.getElementById("btnModeMap");
const btnModeGraph = document.getElementById("btnModeGraph");
const btnDim2D = document.getElementById("btnDim2D");
const btnDim3D = document.getElementById("btnDim3D");

// Application State
const relate = new RelateClient();
const heistSession = new HeistSession();
let activeMode = "map"; // "map" | "graph"
let activeDimension = "2d"; // "2d" | "3d"
let currentLevelIndex = 0;
let selectedNode = null;
let selectedEdge = null;
let latestSnapshot = { nodes: [], edges: [] };
let activeLevels = [];

async function executeStatements(rawCypher) {
  const statements = (rawCypher || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  let lastResult = { data: [], durationMs: 0 };
  for (const stmt of statements) {
    const res = await relate.query(stmt);
    lastResult = {
      data: res.data,
      durationMs: +(lastResult.durationMs + (res.durationMs || 0)).toFixed(2)
    };
  }
  return lastResult;
}

async function fetchLevels() {
  const res = await fetch("/api/levels");
  activeLevels = await res.json();
  if (activeLevels.length === 0) {
    activeLevels = [{ id: 1, title: "Loading…", parMoves: 0, cypherSeed: "" }];
  }
}

async function saveCurrentLevelToServer(overrides = {}) {
  const current = activeLevels[currentLevelIndex];
  if (!current) return;
  const levelObj = serializeGraphToLevel(latestSnapshot, {
    id: current.id,
    title: overrides.title ?? current.title,
    parMoves: overrides.parMoves ?? current.parMoves
  });
  await fetch(`/api/levels/${current.id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(levelObj)
  });
  await fetchLevels();
  hud.setLevels(activeLevels, levelObj.id);
}

async function loadLevel(index) {
  const level = activeLevels[index];
  if (!level) return;
  currentLevelIndex = index;
  heistSession.reset(level);
  selectedNode = null;
  selectedEdge = null;
  zooMap.selectedAnimalId = null;
  zooMap.selectedZoneId = null;
  zooMap.selectedBarrier = null;
  commsPanel.reset(level.title);
  cypherConsole?.resetTrace();
  cypherConsole?.appendLog(`Level ${level.id} loaded: "${level.title}"`, "info");
  const loadRes = await executeStatements(level.cypherSeed);
  commsPanel.setCypherTelemetry(level.cypherSeed, loadRes.durationMs);
  cypherConsole?.setCypherTelemetry(level.cypherSeed, loadRes.durationMs);
  studioDrawer.repl?.addToHistory(level.cypherSeed);
  await refreshAll(level);
  studioDrawer.setLevelMeta({ title: level.title, parMoves: level.parMoves });
}

async function refreshAll(levelOverride) {
  const level = levelOverride || activeLevels[currentLevelIndex];
  latestSnapshot = await relate.fetchFullGraph();
  zooMap.setGraph(latestSnapshot);
  if (zooMap3d) {
    zooMap3d.renderGraph(latestSnapshot);
  }
  visualizer.setGraph(latestSnapshot);
  if (visualizer3d) {
    visualizer3d.setGraph(latestSnapshot);
  }

  studioDrawer.updateGraph(latestSnapshot);

  const winStatus = heistSession.checkWin(latestSnapshot);

  hud.updateState({
    escaped: winStatus.escapedCount,
    total: winStatus.totalAnimals,
    moves: heistSession.movesUsed,
    alert: false,
    levelTitle: level?.title,
    parMoves: level?.parMoves || 0,
    hasWon: winStatus.hasWon,
    hasNextLevel: currentLevelIndex < activeLevels.length - 1,
    currentLevelId: level?.id
  });

  if (selectedNode) {
    const freshNode = latestSnapshot.nodes.find((n) => n.id === selectedNode.id);
    if (freshNode) {
      selectedNode = {
        id: freshNode.id,
        label: Array.isArray(freshNode.labels) ? freshNode.labels[0] : (freshNode.label || freshNode.labels),
        props: freshNode.props || {}
      };
      commsPanel.setSelection(selectedNode, latestSnapshot);
      studioDrawer.setSelection({ node: selectedNode, nodeMap: visualizer.nodeMap });
    }
  } else if (selectedEdge) {
    const freshEdge = latestSnapshot.edges.find((e) => e.id === selectedEdge.id);
    if (freshEdge) {
      selectedEdge = freshEdge;
      studioDrawer.setSelection({ edge: freshEdge, nodeMap: visualizer.nodeMap, allEdges: latestSnapshot.edges });
    }
  }

  // Check win condition
  if (winStatus.hasWon) {
    if (zooMap.waitForAnimations) {
      await zooMap.waitForAnimations();
      await new Promise((r) => setTimeout(r, 450));
    }
    victoryModal.show({
      levelTitle: level.title,
      movesUsed: heistSession.movesUsed,
      parMoves: level.parMoves,
      stars: winStatus.stars,
      hasNextLevel: currentLevelIndex < activeLevels.length - 1
    });
  }
}

// Mode & Dimension Switching (Map/Graph × 2D/3D)
function updateView() {
  btnModeMap?.classList.toggle("active", activeMode === "map");
  btnModeGraph?.classList.toggle("active", activeMode === "graph");
  btnDim2D?.classList.toggle("active", activeDimension === "2d");
  btnDim3D?.classList.toggle("active", activeDimension === "3d");

  // Contextual tooltips
  if (activeMode === "map") {
    if (btnDim2D) btnDim2D.title = "2D Zoo Map";
    if (btnDim3D) btnDim3D.title = "3D Diorama";
  } else {
    if (btnDim2D) btnDim2D.title = "2D Graph X-Ray";
    if (btnDim3D) btnDim3D.title = "3D Strata";
  }

  const isMap = activeMode === "map";
  const is2D = activeDimension === "2d";

  zooMap?.classList.toggle("hidden", !(isMap && is2D));
  zooMap3d?.classList.toggle("hidden", !(isMap && !is2D));
  visualizer?.classList.toggle("hidden", !(!isMap && is2D));
  visualizer3d?.classList.toggle("hidden", !(!isMap && !is2D));

  commsPanel?.classList.toggle("hidden", !isMap);
  studioDrawer?.classList.toggle("hidden", isMap);

  if (isMap) {
    cypherConsole?.removeAttribute("compact");
  } else if (studioDrawer?.isCollapsed) {
    cypherConsole?.setAttribute("compact", "");
  } else {
    cypherConsole?.removeAttribute("compact");
  }

  if (!isMap && is2D) {
    visualizer?.recenter?.();
  }
}

btnModeMap?.addEventListener("click", () => {
  if (activeMode === "map") return;
  activeMode = "map";
  updateView();
});

btnModeGraph?.addEventListener("click", () => {
  if (activeMode === "graph") return;
  activeMode = "graph";
  updateView();
});

btnDim2D?.addEventListener("click", () => {
  if (activeDimension === "2d") return;
  activeDimension = "2d";
  updateView();
});

btnDim3D?.addEventListener("click", () => {
  if (activeDimension === "3d") return;
  activeDimension = "3d";
  updateView();
});

// Selection & Inspection Wiring
zooMap.addEventListener("node-select", (e) => {
  selectedNode = e.detail;
  selectedEdge = null;
  studioDrawer.repl.inspectNode(selectedNode);
  commsPanel.setSelection(selectedNode, latestSnapshot);
  studioDrawer.setSelection({ node: selectedNode, nodeMap: visualizer.nodeMap });
});

zooMap.addEventListener("barrier-select", (e) => {
  selectedNode = null;
  selectedEdge = null;
  commsPanel.setBarrierSelection(e.detail, latestSnapshot);
});

commsPanel.addEventListener("entity-select", (e) => {
  const node = e.detail;
  if (!node) return;
  selectedNode = {
    id: node.id,
    label: Array.isArray(node.labels) ? node.labels[0] : (node.label || node.labels || "Animal"),
    labels: Array.isArray(node.labels) ? node.labels : [node.label || "Animal"],
    props: node.props || {}
  };
  selectedEdge = null;
  if (zooMap) {
    const isAnimal = selectedNode.label === "Animal" || (Array.isArray(selectedNode.labels) && selectedNode.labels.includes("Animal"));
    const isItem = selectedNode.label === "Item" || (Array.isArray(selectedNode.labels) && selectedNode.labels.includes("Item"));
    const isContainer = selectedNode.label === "Container" || (Array.isArray(selectedNode.labels) && selectedNode.labels.includes("Container"));
    const fallbackEmoji = isAnimal ? "🐾" : (isItem ? "📦" : (isContainer ? "🗄️" : "📍"));

    if (isAnimal) {
      zooMap.selectedAnimalId = node.id;
    }
    zooMap.selectedZoneId = null;
    zooMap.selectedBarrier = null;
    if (zooMap.hintEl) {
      zooMap.hintEl.textContent = `Selected: ${node.props?.emoji || fallbackEmoji} ${node.props?.name || node.id} (${selectedNode.label})`;
    }
    if (typeof zooMap._render === "function") zooMap._render();
  }
  commsPanel.setSelection(selectedNode, latestSnapshot);
  studioDrawer.setSelection({ node: selectedNode, nodeMap: visualizer.nodeMap });
});

visualizer.addEventListener("node-select", (e) => {
  selectedNode = e.detail.node;
  selectedEdge = null;
  commsPanel.setSelection(selectedNode, latestSnapshot);
  studioDrawer.setSelection(e.detail);
});

visualizer.addEventListener("edge-select", (e) => {
  selectedEdge = e.detail.edge;
  selectedNode = null;
  studioDrawer.setSelection(e.detail);
});

if (visualizer3d) {
  visualizer3d.addEventListener("node-select", (e) => {
    selectedNode = e.detail.node;
    selectedEdge = null;
    commsPanel.setSelection(selectedNode, latestSnapshot);
    studioDrawer.setSelection({ node: selectedNode, nodeMap: visualizer3d.nodeMap });
  });

  visualizer3d.addEventListener("edge-select", (e) => {
    selectedEdge = e.detail.edge;
    selectedNode = null;
    studioDrawer.setSelection({ edge: selectedEdge, nodeMap: visualizer3d.nodeMap, allEdges: latestSnapshot.edges });
  });
}

if (zooMap3d) {
  zooMap3d.addEventListener("node-select", (e) => {
    selectedNode = e.detail.node;
    selectedEdge = null;
    if (selectedNode) {
      commsPanel.setSelection(selectedNode, latestSnapshot);
      studioDrawer.setSelection({ node: selectedNode, nodeMap: visualizer.nodeMap });
    }
  });

  zooMap3d.addEventListener("edge-select", (e) => {
    selectedEdge = e.detail.edge;
    selectedNode = null;
    if (selectedEdge) {
      studioDrawer.setSelection({ edge: selectedEdge, nodeMap: visualizer.nodeMap, allEdges: latestSnapshot.edges });
    }
  });
}

document.addEventListener("edge-select", (e) => {
  if (e.target !== visualizer) {
    selectedEdge = e.detail.edge;
    selectedNode = null;
  }
});

studioDrawer.addEventListener("edge-type-change", (e) => {
  visualizer.setEdgeType(e.detail.relType);
});

studioDrawer.addEventListener("studio-toggle", (e) => {
  if (activeMode === "graph") {
    if (e.detail?.collapsed) {
      cypherConsole?.setAttribute("compact", "");
    } else {
      cypherConsole?.removeAttribute("compact");
    }
  }
});

// Gameplay Action Dispatching
commsPanel.addEventListener("execute-action", async (e) => {
  const { cypher, verb } = e.detail;
  if (verb === "SIGNAL_GETAWAY") {
    commsPanel.appendDialogue("🚨 ALL CLEAR! THE SQUAD BREAKS OUT TOGETHER! RUSH THE EXIT!");
  }
  heistSession.recordMove();
  const res = await executeStatements(cypher);
  commsPanel.setCypherTelemetry(cypher, res.durationMs);
  cypherConsole?.logTelemetry({ verb, cypher, durationMs: res.durationMs });
  await refreshAll();
});

commsPanel.addEventListener("open-cypher-repl", (e) => {
  const { cypher } = e.detail;
  if (cypherConsole) {
    if (cypherConsole.isOpen()) {
      cypherConsole.close();
    } else {
      cypherConsole.open(cypher);
    }
  }
});

// Victory Dialog Events
victoryModal.addEventListener("replay-level", async () => {
  await loadLevel(currentLevelIndex);
});

victoryModal.addEventListener("next-level", async () => {
  const nextIndex = currentLevelIndex + 1;
  if (nextIndex < activeLevels.length) {
    await loadLevel(nextIndex);
  }
});

hud.addEventListener("next-level", async () => {
  const nextIndex = currentLevelIndex + 1;
  if (nextIndex < activeLevels.length) {
    await loadLevel(nextIndex);
  }
});

hud.addEventListener("show-victory", () => {
  const level = activeLevels[currentLevelIndex];
  if (!level) return;
  const winStatus = heistSession.checkWin(latestSnapshot);
  victoryModal.show({
    levelTitle: level.title,
    movesUsed: heistSession.movesUsed,
    parMoves: level.parMoves,
    stars: winStatus.stars,
    hasNextLevel: currentLevelIndex < activeLevels.length - 1
  });
});

// Graph Mutations (Studio Palette & Inspector)
document.addEventListener("node-create", async (e) => {
  const cypher = CypherMutations.createNode(e.detail);
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("edge-create", async (e) => {
  const cypher = CypherMutations.createEdge(e.detail);
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("node-delete", async (e) => {
  const cypher = CypherMutations.deleteNode(e.detail.id);
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("edge-delete", async (e) => {
  const cypher = CypherMutations.deleteEdge(e.detail.id);
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("edge-add-reverse", async (e) => {
  const cypher = `MATCH (b), (a) WHERE id(b) = ${e.detail.sourceId} AND id(a) = ${e.detail.targetId} CREATE (b)-[r:CONNECTS_TO {icon: '➡️', locked: false}]->(a);`;
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("edge-toggle-bidirectional", async (e) => {
  const cypher = CypherMutations.toggleBidirectionalEdge(e.detail);
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("edge-update", async (e) => {
  const cypher = CypherMutations.updateEdge({
    edgeId: e.detail.id,
    preset: e.detail.preset,
    props: e.detail.props
  });
  await executeStatements(cypher);
  await refreshAll();
});

document.addEventListener("node-update", async (e) => {
  const cypher = CypherMutations.updateNodeProps({
    nodeId: e.detail.id,
    props: e.detail.props
  });
  if (cypher) {
    await executeStatements(cypher);
    await refreshAll();
  }
});

// Level Persistence & Creation
document.addEventListener("level-save-server", async (e) => {
  await saveCurrentLevelToServer(e.detail);
  cypherConsole?.appendLog("Saved to disk (.cypher & .rl synced)", "info");
});

document.addEventListener("level-export-cypher", (e) => {
  const current = activeLevels[currentLevelIndex];
  if (!current) return;
  const levelObj = serializeGraphToLevel(latestSnapshot, {
    id: current.id,
    title: e.detail?.title ?? current.title,
    parMoves: e.detail?.parMoves ?? current.parMoves
  });
  downloadLevelCypher(levelObj);
  cypherConsole?.appendLog(`Exported level-${String(current.id).padStart(2, "0")}.cypher`, "info");
});

document.addEventListener("level-create-new", async () => {
  const nextId = activeLevels.reduce((max, l) => Math.max(max, l.id), 0) + 1;
  const starterSeed = `MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: ${nextId}, title: 'Level ${nextId}: New Heist', parMoves: 3}),
  (milo:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', trait: 'climber', escaped: false}),
  (cage:Zone {name: 'Primate Pen', emoji: '🌿', biome: 'grass', isExit: false}),
  (exit:Zone {name: 'Service Exit', emoji: '🚪', biome: 'exit', isExit: true}),
  (milo)-[:IN_ZONE]->(cage),
  (cage)-[:CONNECTS_TO {icon: '🚪', locked: false}]->(exit);`;
  const newLevel = {
    id: nextId,
    title: `Level ${nextId}: New Heist`,
    subtitle: `Level ${nextId} · Par 3 moves`,
    parMoves: 3,
    unlockedVerbs: ["TRAVERSE", "TAKE", "TRADE", "UNLOCK", "ESCAPE"],
    cypherSeed: starterSeed
  };
  activeLevels.push(newLevel);
  const newIndex = activeLevels.length - 1;
  hud.setLevels(activeLevels, nextId);
  await loadLevel(newIndex);
  cypherConsole?.appendLog(`Created new Level ${nextId}. Click 'Save Level to Server' or 'Export .cypher' to persist.`, "info");
});

hud.addEventListener("level-change", async (e) => {
  const idx = activeLevels.findIndex((lvl) => lvl.id === e.detail.levelId);
  if (idx !== -1) {
    await loadLevel(idx);
  }
});

hud.addEventListener("reset-game", async () => {
  await loadLevel(currentLevelIndex);
});

// Cypher Console Wiring
if (cypherConsole) {
  cypherConsole.init({
    executeStatements,
    relate,
    refreshAll,
    waitForAnimations: (timeoutMs) => zooMap?.waitForAnimations ? zooMap.waitForAnimations(timeoutMs) : Promise.resolve(),
    setAnimSpeedMultiplier: (mult) => zooMap?.setAnimSpeedMultiplier?.(mult),
    getSnapshot: () => latestSnapshot,
    heistSession
  });

  btnReplToggle?.addEventListener("click", () => {
    cypherConsole.toggle();
  });

  cypherConsole.addEventListener("console-open", () => {
    btnReplToggle?.classList.add("active");
  });

  cypherConsole.addEventListener("console-close", () => {
    btnReplToggle?.classList.remove("active");
  });
}

// Keyboard Hotkeys (` tilde to toggle Cypher Console; E/C to toggle Studio Drawer on graph)
window.addEventListener("keydown", (e) => {
  const target = e.composedPath?.()[0] || e.target;
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  const isInput =
    target?.tagName === "TEXTAREA" ||
    target?.tagName === "INPUT" ||
    target?.isContentEditable ||
    active?.tagName === "TEXTAREA" ||
    active?.tagName === "INPUT" ||
    active?.isContentEditable;

  if (isInput) return;

  if (e.key === "`") {
    e.preventDefault();
    cypherConsole?.toggle();
  }
  if ((e.key === "e" || e.key === "E" || e.key === "c" || e.key === "C") && activeMode === "graph") {
    e.preventDefault();
    studioDrawer?.toggleCollapse();
  }
});

// Bootstrap Application
(async () => {
  try {
    await fetchLevels();
    hud.setLevels(activeLevels, activeLevels[currentLevelIndex]?.id || 1);
    await relate.init();
    await loadLevel(0);
  } catch (err) {
    console.error("Failed to boot Relate WASM:", err);
    cypherConsole?.appendLog(`Failed to boot Relate WASM: ${err.message}`, "error");
  }
})();
