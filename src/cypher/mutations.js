// src/cypher/mutations.js

/**
 * Cypher builders for graph editor mutations (Studio Palette & Inspector).
 */
export const CypherMutations = {
  createNode: ({ label, emoji, name, trait, unlocks, isExit, lockType, locked, species, biome }) => {
    const props = [];
    if (name) props.push(`name: '${name.replace(/'/g, "\\'")}'`);
    if (emoji) props.push(`emoji: '${emoji}'`);
    if (species) props.push(`species: '${species}'`);
    if (trait) props.push(`trait: '${trait}'`);
    if (unlocks) props.push(`unlocks: '${unlocks}'`);
    if (lockType) props.push(`lockType: '${lockType}'`);
    if (typeof locked === "boolean") props.push(`locked: ${locked}`);
    if (typeof isExit === "boolean") props.push(`isExit: ${isExit}`);
    if (biome) props.push(`biome: '${biome}'`);
    if (label === "Animal") props.push(`escaped: false`);
    if (label === "Zone" && isExit === undefined) props.push(`gx: 9, gy: 5, isExit: false`);
    if (label === "Container" && typeof locked !== "boolean") props.push(`locked: true`);

    return `CREATE (n:${label} {${props.join(", ")}}) RETURN n;`;
  },

  createEdge: ({ sourceId, targetId, relType, extraProps = "" }) => {
    const stmts = [];
    const propStr = extraProps || (relType === "CONNECTS_TO" ? " {icon: '➡️', locked: false}" : "");

    if (relType === "CARRIES") {
      // Cardinality: 1 carrier per item; item cannot be in a zone
      stmts.push(`MATCH ()-[r:CARRIES]->(i) WHERE id(i) = ${targetId} DELETE r`);
      stmts.push(`MATCH (i)-[r:IN_ZONE]->() WHERE id(i) = ${targetId} DELETE r`);
    } else if (relType === "IN_ZONE") {
      // Cardinality: 1 zone per item/animal; item cannot be carried
      stmts.push(`MATCH ()-[r:CARRIES]->(i) WHERE id(i) = ${sourceId} DELETE r`);
      stmts.push(`MATCH (e)-[r:IN_ZONE]->() WHERE id(e) = ${sourceId} DELETE r`);
    } else if (relType === "WANTS") {
      // Cardinality: 1 craving per animal
      stmts.push(`MATCH (a)-[r:WANTS]->() WHERE id(a) = ${sourceId} DELETE r`);
    }

    stmts.push(`MATCH (a), (b) WHERE id(a) = ${sourceId} AND id(b) = ${targetId} CREATE (a)-[r:${relType}${propStr}]->(b) RETURN a.name AS from, type(r) AS rel, b.name AS to`);

    return stmts.map((s) => s.trim() + ";").join(" ");
  },

  toggleBidirectionalEdge: ({ sourceId, targetId, makeBidirectional, props = {} }) => {
    if (makeBidirectional) {
      const formatted = Object.entries(props)
        .filter(([k, v]) => v !== undefined && v !== null && k !== "id")
        .map(([k, v]) => {
          if (typeof v === "boolean" || typeof v === "number") return `${k}: ${v}`;
          return `${k}: '${String(v).replace(/'/g, "\\'")}'`;
        })
        .join(", ");
      const propStr = formatted ? ` {${formatted}}` : " {icon: '➡️', locked: false}";
      return `MATCH (b), (a) WHERE id(b) = ${targetId} AND id(a) = ${sourceId} CREATE (b)-[r:CONNECTS_TO${propStr}]->(a) RETURN b.name AS from, type(r) AS rel, a.name AS to;`;
    } else {
      return `MATCH (b)-[r:CONNECTS_TO]->(a) WHERE id(b) = ${targetId} AND id(a) = ${sourceId} DELETE r;`;
    }
  },

  deleteNode: (nodeId) => {
    return `MATCH (n) WHERE id(n) = ${nodeId} DETACH DELETE n;`;
  },

  deleteEdge: (edgeId) => {
    return `MATCH ()-[r]->() WHERE id(r) = ${edgeId} DELETE r;`;
  },

  updateEdge: ({ edgeId, props, preset }) => {
    let propsCypher;
    if (props) {
      const formatted = Object.entries(props)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => {
          if (typeof v === "boolean" || typeof v === "number") return `${k}: ${v}`;
          return `${k}: '${String(v).replace(/'/g, "\\'")}'`;
        })
        .join(", ");
      propsCypher = `{${formatted}}`;
    } else {
      const propMap = {
        door: "{icon: '🚪', locked: false}",
        locked: "{icon: '🔒', lockType: 'security_gate', locked: true}",
        valve: "{icon: '🚰', lockType: 'pipe_valve', locked: true}",
        cage: "{icon: '🗝️', lockType: 'cage_lock', locked: true}",
        grate: "{icon: '💥', lockType: 'heavy_grate', locked: true}",
        pipe: "{icon: '🕳️', trait: 'aquatic', locked: false}",
        vent: "{icon: '🪜', trait: 'climber', locked: false}",
        chute: "{icon: '➡️', locked: false}"
      };
      propsCypher = propMap[preset] || "{locked: false}";
    }
    return `MATCH ()-[r]->() WHERE id(r) = ${edgeId} SET r = ${propsCypher};`;
  },

  updateNodeProps: ({ nodeId, props }) => {
    const setClauses = Object.entries(props || {})
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => {
        if (v === null || v === "") return `n.${k} = null`;
        if (typeof v === "boolean" || typeof v === "number") return `n.${k} = ${v}`;
        return `n.${k} = '${String(v).replace(/'/g, "\\'")}'`;
      })
      .join(", ");

    if (!setClauses) return "";
    return `MATCH (n) WHERE id(n) = ${nodeId} SET ${setClauses};`;
  }
};
