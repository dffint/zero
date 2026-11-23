// src/levels/level-io.js
const STORAGE_KEY = "zoo_escape_custom_levels_v1";

/**
 * Converts a live Relate snapshot ({ nodes, edges }) into a clean,
 * Relate-native level definition with both structured graph data and a Cypher seed
 * containing (:Level) metadata.
 */
export function serializeGraphToLevel(snapshot, { id = 3, title = "Custom Heist", parMoves = 8 } = {}) {
  const nodes = snapshot.nodes || [];
  const edges = snapshot.edges || [];

  // Filter out any existing Level metadata nodes from graph nodes
  const entityNodes = nodes.filter(n => {
    const lbl = Array.isArray(n.labels) ? n.labels[0] : (n.labels || n.label);
    return lbl !== "Level";
  });

  // Assign clean variable aliases (n0, n1, ...) for deterministic Cypher generation
  const aliasMap = new Map();
  const nodeLines = entityNodes.map((n, idx) => {
    const alias = `n${idx}`;
    aliasMap.set(n.id, alias);

    const label = Array.isArray(n.labels) ? n.labels[0] : (n.labels || "Node");
    const props = { ...(n.props || {}) };
    if (label === "Animal") props.escaped = false;

    return `  (${alias}:${label} ${formatCypherProps(props)})`;
  });

  const levelNode = `  (lvl:Level {id: ${Number(id)}, title: '${title.replace(/'/g, "\\'")}', subtitle: 'Custom Level ${id} · Par ${parMoves} moves', parMoves: ${Number(parMoves)}, unlockedVerbs: ['TRAVERSE', 'TAKE', 'TRADE', 'UNLOCK', 'ESCAPE']})`;

  const edgeLines = edges
    .filter((e) => aliasMap.has(e.source) && aliasMap.has(e.target) && e.type !== "IN_LEVEL")
    .map((e) => {
      const src = aliasMap.get(e.source);
      const dst = aliasMap.get(e.target);
      const props = { ...(e.props || {}) };
      const propStr = Object.keys(props).length > 0 ? ` ${formatCypherProps(props)}` : "";
      return `  (${src})-[:${e.type}${propStr}]->(${dst})`;
    });

  const cypherSeed = [
    `// ==========================================`,
    `// Zoo Escape - ${title}`,
    `// Par: ${parMoves} moves | Verbs: TRAVERSE, TAKE, TRADE, UNLOCK, ESCAPE`,
    `// ==========================================`,
    "",
    "MATCH (n) DETACH DELETE n;",
    `CREATE\n${[levelNode, ...nodeLines, ...edgeLines].join(",\n")};`
  ].join("\n");

  return {
    id: Number(id),
    title,
    subtitle: `Custom Level ${id} · Par ${parMoves} moves`,
    parMoves: Number(parMoves),
    unlockedVerbs: ["TRAVERSE", "TAKE", "TRADE", "UNLOCK", "ESCAPE"],
    nodes: entityNodes,
    edges: edges.filter(e => e.type !== "IN_LEVEL"),
    cypherSeed
  };
}

function formatCypherProps(obj) {
  const entries = Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => {
      if (typeof v === "string") return `${k}: '${v.replace(/'/g, "\\'")}'`;
      if (typeof v === "boolean" || typeof v === "number") return `${k}: ${v}`;
      return `${k}: '${JSON.stringify(v)}'`;
    });
  return `{${entries.join(", ")}}`;
}

/**
 * Saves a level into localStorage by level ID so it overrides or extends CAMPAIGN_LEVELS.
 */
export function saveCustomLevelToBrowser(levelObj) {
  const existing = loadCustomLevelsFromBrowser();
  existing[levelObj.id] = levelObj;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
}

export function loadCustomLevelsFromBrowser() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

/**
 * Triggers a clean browser file download (e.g. level-03.cypher) for declarative Relate Cypher.
 */
export function downloadLevelCypher(levelObj) {
  const padded = String(levelObj.id).padStart(2, "0");
  const filename = `level-${padded}.cypher`;
  const blob = new Blob([levelObj.cypherSeed], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Triggers a browser file download (e.g. level-03.json) for legacy compatibility.
 */
export function downloadLevelJson(levelObj) {
  const padded = String(levelObj.id).padStart(2, "0");
  const filename = `level-${padded}.json`;
  const blob = new Blob([JSON.stringify(levelObj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
