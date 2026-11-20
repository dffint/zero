// src/cli/ascii-renderer.js

// ANSI color helpers
export const c = {
  reset: "\x1b[0m",
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[90m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  brightYellow: (s) => `\x1b[93m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  magenta: (s) => `\x1b[35m${s}\x1b[0m`,
  blue: (s) => `\x1b[34m${s}\x1b[0m`,
  bgBlue: (s) => `\x1b[44m${s}\x1b[0m`
};

/**
 * Strips ANSI escape codes for testing and length computation.
 */
export function stripAnsi(str) {
  return (str || "").replace(/\x1b\[[0-9;]*m/g, "");
}

/**
 * Generates star string (⭐⭐⭐) based on count.
 */
export function formatStars(count) {
  if (count >= 3) return "⭐⭐⭐";
  if (count === 2) return "⭐⭐";
  return "⭐";
}

/**
 * Renders the Squad Status HUD.
 */
export function renderSquadHud(snapshot, session) {
  const nodes = snapshot.nodes || [];
  const edges = snapshot.edges || [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const animals = nodes.filter((n) => {
    const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
    return lbls.includes("Animal");
  });

  const lines = [];
  lines.push(c.bold("🐾 Squad Status:"));

  for (const animal of animals) {
    const p = animal.props || {};
    const emoji = p.emoji || "🐾";
    const name = p.name || "Animal";
    const trait = p.trait ? `[${p.trait}]` : "";

    if (p.escaped) {
      lines.push(`  ${emoji} ${c.bold(name)} ${c.dim(trait)}  ${c.green("🚪 [ESCAPED TO FREEDOM]")}`);
      continue;
    }

    // Find current zone
    const inZoneEdge = edges.find((e) => e.source === animal.id && e.type === "IN_ZONE");
    const zone = inZoneEdge ? nodeById.get(inZoneEdge.target) : null;
    const zoneName = zone ? `${zone.props?.emoji || "📍"} ${zone.props?.name}` : "Unknown";

    // Carried items
    const carried = edges
      .filter((e) => e.source === animal.id && e.type === "CARRIES")
      .map((e) => nodeById.get(e.target))
      .filter(Boolean);
    const carriedStr = carried.length > 0 ? carried.map((i) => `${i.props?.emoji || ""} ${i.props?.name}`).join(", ") : "(None)";

    // Cravings / Wants
    const wanted = edges
      .filter((e) => e.source === animal.id && e.type === "WANTS")
      .map((e) => nodeById.get(e.target))
      .filter(Boolean);
    const wantsStr = wanted.length > 0 ? ` ${c.yellow(`(Wants: ${wanted.map((w) => `${w.props?.emoji || ""} ${w.props?.name}`).join(", ")})`)}` : "";

    lines.push(`  ${emoji} ${c.bold(name)} ${c.cyan(trait)} in ${c.bold(zoneName)} | Carrying: ${carriedStr}${wantsStr}`);
  }

  const moves = session?.movesUsed ?? 0;
  const par = session?.parMoves ?? 0;
  const stars = session?.getStars ? session.getStars() : 3;
  const starStr = formatStars(stars);

  lines.push("");
  lines.push(
    `  ${c.bold(`[Par: ${par} | Moves: ${moves}/${par} | ${starStr}]`)}  ${c.dim("Objective: Escape all squad members through Service Exit.")}`
  );

  return lines.join("\n");
}

/**
 * Renders the Cypher card executed by a macro.
 */
export function renderCypherCard(cypher) {
  const formatted = (cypher || "").trim();
  return `${c.cyan("[⚡ Cypher Executed]:")}\n  ${c.dim(formatted)}`;
}

/**
 * Formats a Relate query result as an ASCII box table.
 */
export function renderTable(result) {
  if (!result || !result.columns || result.columns.length === 0) {
    return c.dim("(No rows returned)");
  }

  const cols = result.columns;
  const rows = (result.rows || []).map((r) =>
    Array.isArray(r) ? r : cols.map((col) => r[col])
  );

  // Compute column widths
  const colWidths = cols.map((col, idx) => {
    let max = String(col).length;
    for (const row of rows) {
      const val = row[idx] !== undefined && row[idx] !== null ? String(row[idx]) : "";
      if (val.length > max) max = val.length;
    }
    return Math.max(max, 4);
  });

  const topBorder = `┌${colWidths.map((w) => "─".repeat(w + 2)).join("┬")}┐`;
  const midBorder = `├${colWidths.map((w) => "─".repeat(w + 2)).join("┼")}┤`;
  const botBorder = `└${colWidths.map((w) => "─".repeat(w + 2)).join("┴")}┘`;

  const headerLine = `│${cols.map((col, i) => ` ${c.bold(String(col).padEnd(colWidths[i]))} `).join("│")}│`;

  const rowLines = rows.map((row) => {
    const cells = row.map((val, i) => {
      const str = val !== undefined && val !== null ? String(val) : "";
      return ` ${str.padEnd(colWidths[i])} `;
    });
    return `│${cells.join("│")}│`;
  });

  return [topBorder, headerLine, midBorder, ...rowLines, botBorder].join("\n");
}

/**
 * The iconic Zero-Day Hacker Breakout Easter Egg Banner.
 */
export function renderZeroDayBanner(moves = 1, par = 12) {
  const line1 = "╔═══════════════════════════════════════════════════════════════════════╗";
  const line2 = "║                      🚨 ZERO-DAY HEIST DETECTED 🚨                    ║";
  const line3 = "║                                                                       ║";
  const line4 = "║  You didn't break out of the zoo...                                   ║";
  const line5 = "║  YOU ESCAPED THE ENTIRE SIMULATION!                                   ║";
  const line6 = "║                                                                       ║";
  const line7 = `║  Moves: ${String(moves).padEnd(2)} |  Par: ${String(par).padEnd(2)}                                                 ║`;
  const line8 = "║  Exploit: Direct Root Mutation on (:Animal {escaped: true})           ║";
  const line9 = "║  Rating: ⭐⭐⭐⭐⭐ [CYPHER ROOT ACCESS GRANTED]                         ║";
  const lineA = "║                                                                       ║";
  const lineB = "║  \"Why pick locks when you have write access to the database?\"         ║";
  const lineC = "╚═══════════════════════════════════════════════════════════════════════╝";

  return [
    c.brightYellow(line1),
    c.red(line2),
    c.brightYellow(line3),
    c.cyan(line4),
    c.bold(c.green(line5)),
    c.brightYellow(line6),
    c.yellow(line7),
    c.magenta(line8),
    c.brightYellow(line9),
    c.brightYellow(lineA),
    c.dim(lineB),
    c.brightYellow(lineC)
  ].join("\n");
}

/**
 * Standard Heist Victory Banner.
 */
export function renderVictoryBanner(stars, moves, par) {
  const starStr = formatStars(stars);
  const border = "═════════════════════════════════════════════════════════════════";
  return [
    c.green(`╔${border}╗`),
    c.green(`║                     🎉 HEIST SUCCESSFUL! 🎉                   ║`),
    c.green(`║                                                               ║`),
    c.cyan(`║  All animals escaped through the exit gate!                   ║`),
    c.bold(c.yellow(`║  Moves Used: ${String(moves).padEnd(2)} |  Par: ${String(par).padEnd(2)}  |  Rating: ${starStr.padEnd(8)}                 ║`)),
    c.green(`╚${border}╝`)
  ].join("\n");
}

/**
 * Help and command cheatsheet.
 */
export function renderHelp() {
  return [
    c.bold("🕹️  ZOO ESCAPE TERMINAL EDITION - COMMANDS:"),
    "",
    `  ${c.bold("<animal> move <zone>")}           Move squad member to connected zone (e.g. 'inky move plaza')`,
    `  ${c.bold("<animal> take <item>")}           Pick up loose item or steal from guard ('inky take keycard')`,
    `  ${c.bold("<animal> crack <container>")}     Pick safe/lockbox dial with lockpick trait ('bandit crack safe')`,
    `  ${c.bold("<animal> unlock <gate>")}         Unlock gate or container with keycard/token ('inky unlock exit')`,
    `  ${c.bold("<animal> trade <item> <partner>")} Give craving item to partner in exchange for key/tool`,
    `  ${c.bold("<animal> drop <item>")}           Drop carried item onto current zone floor`,
    `  ${c.bold("<animal> escape")}                Escape to freedom when in Exit Zone!`,
    "",
    c.bold("🗺️  FACILITY NAVIGATION & GAME STATE:"),
    `  ${c.bold("map")} / ${c.bold("status")}                      Display ASCII map of zoo chambers and squad HUD`,
    `  ${c.bold("hint")} / ${c.bold("solution")}                   Get next optimal step from the verified 3-star solver`,
    `  ${c.bold("reset")}                          Restart the current level`,
    `  ${c.bold("level <1-7>")}                    Jump to a specific campaign level`,
    `  ${c.bold("levels")}                         List all 7 campaign levels`,
    "",
    c.bold("⚡ CYPHER DATABASE HACKING:"),
    `  ${c.bold("cypher <statement>")}             Execute raw Cypher query against facility database`,
    `  ${c.bold("MATCH (a:Animal) RETURN a.name")} Direct Cypher inspection runs instantly and outputs ASCII table`,
    `  ${c.bold("exit")} / ${c.bold("quit")}                      Exit the game`
  ].join("\n");
}

/**
 * Renders the ASCII Map showing all zones, contents, and connecting corridors.
 */
export function renderMap(snapshot, level) {
  const nodes = snapshot.nodes || [];
  const edges = snapshot.edges || [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const zones = nodes.filter((n) => {
    const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
    return lbls.includes("Zone");
  });

  const lines = [];
  const title = level?.title || "Zoo Facility";
  lines.push(c.bold(`🗺️  FACILITY MAP: ${title}`));
  lines.push("─".repeat(50));

  // Render each Zone Card
  for (const zone of zones) {
    const zp = zone.props || {};
    const isExit = Boolean(zp.isExit);
    const zoneEmoji = zp.emoji || "📍";
    const exitBadge = isExit ? ` ${c.bold(c.green("(EXIT ZONE 🚪)"))}` : "";

    lines.push(`${zoneEmoji} ${c.bold(zp.name)}${exitBadge}`);

    // Animals in this zone
    const animals = edges
      .filter((e) => e.target === zone.id && e.type === "IN_ZONE")
      .map((e) => nodeById.get(e.source))
      .filter((n) => {
        if (!n) return false;
        const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
        return lbls.includes("Animal");
      });

    if (animals.length > 0) {
      const animalStrs = animals.map((a) => {
        const carried = edges
          .filter((e) => e.source === a.id && e.type === "CARRIES")
          .map((e) => nodeById.get(e.target))
          .filter(Boolean);
        const itemStr = carried.length > 0 ? ` (carrying: ${carried.map((i) => `${i.props?.emoji || ""} ${i.props?.name}`).join(", ")})` : "";
        return `${a.props?.emoji || "🐾"} ${a.props?.name}${itemStr}`;
      });
      lines.push(`   Squad: ${animalStrs.join(", ")}`);
    }

    // Items on floor
    const items = edges
      .filter((e) => e.target === zone.id && e.type === "IN_ZONE")
      .map((e) => nodeById.get(e.source))
      .filter((n) => {
        if (!n) return false;
        const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
        return lbls.includes("Item");
      });

    if (items.length > 0) {
      lines.push(`   Floor Items: ${items.map((i) => `${i.props?.emoji || "📦"} ${i.props?.name}`).join(", ")}`);
    }

    // Containers in zone
    const containers = edges
      .filter((e) => e.target === zone.id && e.type === "IN_ZONE")
      .map((e) => nodeById.get(e.source))
      .filter((n) => {
        if (!n) return false;
        const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
        return lbls.includes("Container");
      });

    if (containers.length > 0) {
      const containerStrs = containers.map((cNode) => {
        const cp = cNode.props || {};
        const lockStatus = cp.locked ? c.red("[🔒 Locked]") : c.green("[🔓 Open]");
        return `${cp.emoji || "🗄️"} ${cp.name} ${lockStatus}`;
      });
      lines.push(`   Containers: ${containerStrs.join(", ")}`);
    }

    // Connecting Passageways
    const conns = edges.filter(
      (e) => e.type === "CONNECTS_TO" && (e.source === zone.id || e.target === zone.id)
    );

    if (conns.length > 0) {
      const connStrs = conns.map((conn) => {
        const otherId = conn.source === zone.id ? conn.target : conn.source;
        const other = nodeById.get(otherId);
        const otherName = other ? other.props?.name : "Unknown";
        const cp = conn.props || {};
        const isLocked = cp.locked === true;
        const lockBadge = isLocked ? c.red(`[🔒 Locked: ${cp.lockType || "Gate"}]`) : c.green("[Open]");
        const traitBadge = cp.trait ? ` ${c.cyan(`(${cp.trait} only)`)}` : "";
        return `${cp.icon || "➡️"} ${otherName} ${lockBadge}${traitBadge}`;
      });
      lines.push(`   Pathways: ${connStrs.join(" | ")}`);
    }

    lines.push("");
  }

  return lines.join("\n");
}
