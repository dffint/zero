import type { DungeonBus } from "../bus";
import type { DungeonCommand, DungeonRepository, GraphDriver } from "../db/queries";

export interface GraphEdge {
  from: string;
  to: string;
  locked: boolean;
  lockType?: string;
}

export function canHeroUnlock(
  hasKey: boolean,
  lockType?: string,
  heroTrait?: string
): boolean {
  if (hasKey) return true;
  if (!lockType || !heroTrait) return false;
  if (heroTrait === "heavy" && (lockType === "heavy_grate" || lockType === "pipe_valve")) return true;
  if (heroTrait === "lockpick" && (lockType === "padlock" || lockType === "cage_lock" || lockType === "safe_dial")) return true;
  return false;
}

// Pure BFS shortest-path step on the discovered Zone topology
export function nextStepToward(
  startZoneId: string,
  goalZoneIds: Set<string>,
  edges: GraphEdge[],
  canUnlock = false,
  heroTrait?: string
): string | null {
  if (goalZoneIds.has(startZoneId)) return null;

  const queue: Array<{ zone: string; firstStep: string | null }> = [
    { zone: startZoneId, firstStep: null },
  ];
  const seen = new Set<string>([startZoneId]);

  while (queue.length > 0) {
    const { zone, firstStep } = queue.shift()!;
    for (const e of edges) {
      if (e.locked && !canHeroUnlock(canUnlock, e.lockType, heroTrait)) continue;
      const neighbor = e.from === zone ? e.to : e.to === zone ? e.from : null;
      if (!neighbor || seen.has(neighbor)) continue;

      const step = firstStep ?? neighbor;
      if (goalZoneIds.has(neighbor)) return step;

      seen.add(neighbor);
      queue.push({ zone: neighbor, firstStep: step });
    }
  }
  return null;
}

export interface SwarmSolverOptions {
  stepDelayMs?: number;
  maxRounds?: number;
  showCypher?: boolean;
  expandCypher?: boolean;
  onLog?: (msg: string, kind?: "info" | "error" | "cmd") => void;
  signal?: AbortSignal;
}

/**
 * Parses duration from human inputs like:
 * "0.5" -> 500ms (numbers <= 10 treated as seconds)
 * "0.5s" -> 500ms
 * "200ms" -> 200ms
 * "200" -> 200ms (numbers > 10 treated as milliseconds)
 * "fast" / "0" -> 0ms
 */
export function parseDurationMs(input: string | number | undefined | null, fallbackMs = 150): number {
  if (input === undefined || input === null) return fallbackMs;
  if (typeof input === "number") {
    if (isNaN(input) || input < 0) return fallbackMs;
    return input > 0 && input <= 10 ? Math.round(input * 1000) : Math.round(input);
  }
  const str = String(input).trim().toLowerCase();
  if (!str) return fallbackMs;
  if (str === "fast" || str === "instant" || str === "0") return 0;
  if (str.endsWith("ms")) {
    const val = parseFloat(str.slice(0, -2));
    return isNaN(val) ? fallbackMs : Math.max(0, Math.round(val));
  }
  if (str.endsWith("s")) {
    const val = parseFloat(str.slice(0, -1));
    return isNaN(val) ? fallbackMs : Math.max(0, Math.round(val * 1000));
  }
  const num = parseFloat(str);
  if (isNaN(num)) return fallbackMs;
  return num > 0 && num <= 10 ? Math.round(num * 1000) : Math.max(0, Math.round(num));
}

/**
 * Formats command into in-graph Macro invocation and optional expanded Cypher AST mutation,
 * matching swarm-bot.ts --cypher --expand
 */
export function formatCommandCypher(
  cmd: DungeonCommand,
  heroId: string,
  expand = false
): string[] {
  const lines: string[] = [];
  switch (cmd.type) {
    case "TRADE": {
      const recipientId = String(cmd.payload?.recipientId ?? "");
      lines.push(`  [${heroId} ⚡ MACRO]: :trade ${cmd.targetId} ${recipientId}`);
      if (expand) {
        lines.push(
          `    ↳ MATCH (${heroId})-[:CARRIES]->(i {id: '${cmd.targetId}'}), (${heroId})-[:IN_ZONE]->(z)<-[:IN_ZONE]-(r {id: '${recipientId}'}) CREATE (r)-[:CARRIES]->(i)`
        );
      }
      break;
    }
    case "MOVE":
      lines.push(`  [${heroId} ⚡ MACRO]: :move ${cmd.targetId}`);
      if (expand) {
        lines.push(
          `    ↳ MATCH (${heroId})-[r:IN_ZONE]->(:Zone), (t:Zone {id: '${cmd.targetId}'}) DELETE r CREATE (${heroId})-[:IN_ZONE]->(t) SET t.visited = true`
        );
      }
      break;
    case "TAKE":
      lines.push(`  [${heroId} ⚡ MACRO]: :take ${cmd.targetId}`);
      if (expand) {
        lines.push(
          `    ↳ MATCH (${heroId}), (i:Entity {id: '${cmd.targetId}'})-[r:IN_ZONE]->(:Zone) DELETE r CREATE (${heroId})-[:CARRIES]->(i)`
        );
      }
      break;
    case "UNLOCK":
      lines.push(`  [${heroId} ⚡ MACRO]: :unlock ${cmd.targetId}`);
      if (expand) {
        lines.push(
          `    ↳ MATCH (${heroId})-[:IN_ZONE]->()-[e:CONNECTS_TO]-(t:Zone {id: '${cmd.targetId}'}), (${heroId})-[:CARRIES]->(k) SET e.locked = false DETACH DELETE k`
        );
      }
      break;
    case "DROP":
      lines.push(`  [${heroId} ⚡ MACRO]: :drop ${cmd.targetId}`);
      if (expand) {
        lines.push(
          `    ↳ MATCH (${heroId})-[:CARRIES]->(i {id: '${cmd.targetId}'}), (${heroId})-[:IN_ZONE]->(z) DELETE (i)-[:CARRIES]-() CREATE (i)-[:IN_ZONE]->(z)`
        );
      }
      break;
    case "INTERACT":
      lines.push(`  [${heroId} ⚡ MACRO]: :interact ${cmd.targetId}`);
      if (expand) {
        lines.push(`    ↳ MATCH (e:Entity {id: '${cmd.targetId}'}) SET e.state = 'interacted'`);
      }
      break;
    default:
      lines.push(`  [${heroId} ⚡ MUTATE]: ${cmd.type} -> ${cmd.label}`);
  }
  return lines;
}

export interface ParsedSolveArgs {
  action: "run" | "stop" | "status";
  sync: boolean;
  stepDelayMs: number;
  showCypher: boolean;
  expandCypher: boolean;
}

export function parseSolveArgs(argsString?: string, defaultDelayMs = 150): ParsedSolveArgs {
  const result: ParsedSolveArgs = {
    action: "run",
    sync: false,
    stepDelayMs: defaultDelayMs,
    showCypher: false,
    expandCypher: false,
  };

  if (!argsString || !argsString.trim()) {
    return result;
  }

  const tokens = argsString.trim().split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toLowerCase();
    if (t === "stop" || t === "halt" || t === "cancel") {
      result.action = "stop";
      return result;
    }
    if (t === "status") {
      result.action = "status";
      return result;
    }
    if (t === "sync") {
      result.sync = true;
      result.stepDelayMs = 0;
      continue;
    }
    if (t === "fast") {
      result.stepDelayMs = 0;
      continue;
    }
    if (t === "--cypher" || t === "-c" || t === "cypher") {
      result.showCypher = true;
      continue;
    }
    if (t === "--expand" || t === "-e" || t === "expand") {
      result.showCypher = true;
      result.expandCypher = true;
      continue;
    }
    if (t === "--step" || t === "-s" || t === "--delay" || t === "-d") {
      if (i + 1 < tokens.length) {
        result.stepDelayMs = parseDurationMs(tokens[++i], defaultDelayMs);
      }
      continue;
    }
    if (t.startsWith("--step=") || t.startsWith("step=")) {
      const val = t.split("=")[1];
      result.stepDelayMs = parseDurationMs(val, defaultDelayMs);
      continue;
    }
    // Bare duration token like "0.5s", "500ms", "0.2"
    if (/^\d+(\.\d+)?(s|ms)?$/.test(t)) {
      result.stepDelayMs = parseDurationMs(t, defaultDelayMs);
      continue;
    }
  }

  return result;
}

export interface SwarmSolveResult {
  ok: boolean;
  escaped: boolean;
  rounds: number;
  totalSteps: number;
  error?: string;
}

export async function solveDungeon(
  repo: DungeonRepository,
  driver: GraphDriver,
  bus?: DungeonBus,
  options?: SwarmSolverOptions
): Promise<SwarmSolveResult> {
  const stepDelayMs = options?.stepDelayMs ?? 150;
  const maxRounds = options?.maxRounds ?? 120;
  const showCypher = options?.showCypher ?? false;
  const expandCypher = options?.expandCypher ?? false;
  const onLog = options?.onLog ?? (() => {});
  const signal = options?.signal;

  const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const executeCmd = async (cmd: DungeonCommand, hero: string) => {
    onLog(`[${hero}] EXEC ${cmd.type}: ${cmd.label}`, "cmd");
    if (showCypher) {
      const cypherLines = formatCommandCypher(cmd, hero, expandCypher);
      for (const line of cypherLines) {
        onLog(line, "cmd");
      }
    }
    await repo.executeCommand(cmd);
    totalSteps++;
    if (stepDelayMs > 0) await delay(stepDelayMs);
  };

  if (await repo.checkLevelEscaped()) {
    onLog("All heroes have already escaped! 🎉", "info");
    return { ok: true, escaped: true, rounds: 0, totalSteps: 0 };
  }

  const heroRows = await driver.query<Record<string, unknown>>(
    "MATCH (h:Hero) RETURN h.id AS id, h.trait AS trait ORDER BY h.id"
  );
  const heroIds = heroRows.map((r) => String(Array.isArray(r) ? r[0] : r.id));
  const heroTraits = new Map<string, string>();
  for (const r of heroRows) {
    const id = String(Array.isArray(r) ? r[0] : r.id);
    const trait = String(Array.isArray(r) ? r[1] ?? "" : r.trait ?? "");
    heroTraits.set(id, trait);
  }

  if (heroIds.length === 0) {
    onLog("No heroes found in current dungeon graph.", "error");
    return { ok: false, escaped: false, rounds: 0, totalSteps: 0, error: "No heroes found" };
  }

  onLog(`🤖 Launching autonomous swarm solver for [${heroIds.join(", ")}]...`, "info");

  let rounds = 0;
  let totalSteps = 0;

  while (rounds++ < maxRounds) {
    if (signal?.aborted) {
      onLog("⏹ Swarm solver stopped.", "info");
      return { ok: true, escaped: false, rounds, totalSteps };
    }

    if (await repo.checkLevelEscaped()) {
      onLog(`🎉 All heroes escaped safely in ${rounds - 1} rounds (${totalSteps} total actions)!`, "info");
      bus?.emitStateChanged("swarm-complete", { summary: `All heroes escaped in ${rounds - 1} rounds!` });
      return { ok: true, escaped: true, rounds: rounds - 1, totalSteps };
    }

    for (const heroId of heroIds) {
      if (signal?.aborted) break;

      const room = await repo.getRoomState(heroId);
      if (room.zone.isExit && (await repo.checkLevelEscaped())) {
        break;
      }

      const cmds = room.commands.filter((c) => !c.disabled);
      const hasKey = (room.inventory ?? []).some(
        (i) => i.kind === "item" || i.glb === "key.glb" || (i.name && /key/i.test(i.name))
      );

      // 1. Grab item in current room or unlock adjacent door
      const immediate = cmds.find((c) => c.type === "TAKE" || c.type === "UNLOCK");
      if (immediate) {
        await executeCmd(immediate, heroId);
        continue;
      }

      // 2. Query topology
      const topologyRows = await driver.query<Record<string, unknown>>(`
        MATCH (a:Zone)-[c:CONNECTS_TO]->(b:Zone)
        RETURN a.id AS from, b.id AS to, c.locked AS locked, c.lockType AS lockType
      `);
      const edges: GraphEdge[] = topologyRows.map((r: any) =>
        Array.isArray(r)
          ? { from: String(r[0]), to: String(r[1]), locked: Boolean(r[2]), lockType: r[3] ? String(r[3]) : undefined }
          : { from: String(r.from), to: String(r.to), locked: Boolean(r.locked), lockType: r.lockType ? String(r.lockType) : undefined }
      );

      // 3. Query goals (wants, items, exits)
      const goalsRows = await driver.query<Record<string, unknown>>(`
        OPTIONAL MATCH (needy:Hero)-[:WANTS]->(req:Entity)
        WHERE NOT (needy)-[:CARRIES]->(req)
        OPTIONAL MATCH (needy)-[:IN_ZONE]->(nz:Zone)
        OPTIONAL MATCH (item:Entity {kind: 'item'})-[:IN_ZONE]->(iz:Zone)
        OPTIONAL MATCH (exit:Zone {isExit: true})
        RETURN collect(DISTINCT { needyId: needy.id, needyZone: nz.id, reqId: req.id }) AS wants,
               collect(DISTINCT iz.id) AS itemZones,
               collect(DISTINCT exit.id) AS exitZones
      `);
      const gRow: any = goalsRows[0] ?? {};
      const wants: Array<{ needyId: string; needyZone: string; reqId: string }> =
        (Array.isArray(gRow) ? gRow[0] : gRow.wants)?.filter((w: any) => w?.needyId) ?? [];
      const itemZones = new Set<string>(
        (Array.isArray(gRow) ? gRow[1] : gRow.itemZones)?.filter(Boolean) ?? []
      );
      const exitZones = new Set<string>(
        (Array.isArray(gRow) ? gRow[2] : gRow.exitZones)?.filter(Boolean) ?? []
      );

      // 4. Trade if carrying wanted item
      const carriedIds = new Set((room.inventory ?? []).map((i) => i.id));
      const delivery = wants.find((w) => carriedIds.has(w.reqId));
      const heroTrait = heroTraits.get(heroId);

      let nextZoneId: string | null = null;
      if (delivery) {
        if (delivery.needyZone === room.zone.id) {
          const tradeCmd: DungeonCommand = {
            type: "TRADE",
            label: `Give to ${delivery.needyId}`,
            actorId: heroId,
            targetId: delivery.reqId,
            payload: { recipientId: delivery.needyId },
          };
          await executeCmd(tradeCmd, heroId);
          continue;
        }
        nextZoneId = nextStepToward(room.zone.id, new Set([delivery.needyZone]), edges, hasKey, heroTrait);
      } else if (itemZones.size > 0) {
        nextZoneId = nextStepToward(room.zone.id, itemZones, edges, hasKey, heroTrait);
      } else {
        nextZoneId = nextStepToward(room.zone.id, exitZones, edges, hasKey, heroTrait);
      }

      if (nextZoneId) {
        const moveCmd = cmds.find((c) => c.type === "MOVE" && c.targetId === nextZoneId);
        if (moveCmd) {
          await executeCmd(moveCmd, heroId);
        }
      }
    }
  }

  const escaped = await repo.checkLevelEscaped();
  if (escaped) {
    onLog(`🎉 All heroes escaped safely in ${rounds} rounds!`, "info");
    bus?.emitStateChanged("swarm-complete", { summary: `All heroes escaped in ${rounds} rounds!` });
    return { ok: true, escaped: true, rounds, totalSteps };
  }

  onLog("⚠️ Max rounds reached before all heroes could escape.", "error");
  return { ok: false, escaped: false, rounds, totalSteps, error: "Max rounds reached" };
}
