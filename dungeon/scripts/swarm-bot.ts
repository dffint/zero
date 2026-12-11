import type { DungeonCommand, RoomState } from "../src/db/queries";
import { parseDurationMs } from "../src/kernel";

interface GraphEdge {
  from: string;
  to: string;
  locked: boolean;
  lockType?: string;
}

function canHeroUnlock(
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
function nextStepToward(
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

export interface SwarmOptions {
  stepDelayMs?: number;
  showCypher?: boolean;
  expandCypher?: boolean;
}

export async function connectWsWithRetry(
  wsUrl: string,
  maxAttempts = 40,
  intervalMs = 250
): Promise<{ ws: WebSocket; pending: Map<string, (msg: any) => void> }> {
  let lastError: any = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const ws = new WebSocket(wsUrl);
      const pending = new Map<string, (msg: any) => void>();

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.reqId && pending.has(msg.reqId)) {
            const resolve = pending.get(msg.reqId)!;
            pending.delete(msg.reqId);
            resolve(msg);
          }
        } catch {}
      };

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          ws.close();
          reject(new Error("Connection timeout"));
        }, 2000);
        ws.onopen = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.onerror = (err) => {
          clearTimeout(timer);
          reject(err);
        };
      });

      return { ws, pending };
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await Bun.sleep(intervalMs);
      }
    }
  }
  throw new Error(`Failed to connect to ${wsUrl} after ${maxAttempts} attempts: ${lastError?.message ?? lastError}`);
}

export async function runHeroAgent(
  wsUrl: string,
  heroId: string,
  optionsOrDelay: number | SwarmOptions = 150
) {
  const options: SwarmOptions =
    typeof optionsOrDelay === "number"
      ? { stepDelayMs: optionsOrDelay }
      : optionsOrDelay;
  const stepDelayMs = options.stepDelayMs ?? 150;
  const showCypher = options.showCypher ?? Boolean(Bun.env.CYPHER || Bun.argv.includes("--cypher") || Bun.argv.includes("--expand"));
  const expandCypher = options.expandCypher ?? Boolean(Bun.env.EXPAND || Bun.argv.includes("--expand"));
  const { ws, pending } = await connectWsWithRetry(wsUrl, 20, 200);

  let seq = 0;
  const rpc = (payload: Record<string, unknown>): Promise<any> => {
    const reqId = `${heroId}-${++seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(reqId);
        reject(new Error(`[${heroId}] Timeout on ${payload.type} (${reqId})`));
      }, 5000);

      pending.set(reqId, (msg) => {
        clearTimeout(timer);
        if (msg.type === "ERROR") reject(new Error(`[${heroId}] Server error: ${msg.message}`));
        else resolve(msg);
      });

      ws.send(JSON.stringify({ ...payload, reqId }));
    });
  };

  const dispatch = async (cmd: DungeonCommand) => {
    if (showCypher) {
      if (cmd.type === "TRADE" && cmd.payload?.recipientId) {
        console.log(`  [${heroId} ⚡ MACRO]: :trade ${cmd.targetId} ${cmd.payload.recipientId}`);
        if (expandCypher) {
          console.log(`    ↳ MATCH (${heroId})-[:CARRIES]->(i {id: '${cmd.targetId}'}), (${heroId})-[:IN_ZONE]->(z)<-[:IN_ZONE]-(r {id: '${cmd.payload.recipientId}'}) CREATE (r)-[:CARRIES]->(i)`);
        }
      } else if (cmd.type === "MOVE") {
        console.log(`  [${heroId} ⚡ MACRO]: :move ${cmd.targetId}`);
        if (expandCypher) {
          console.log(`    ↳ MATCH (${heroId})-[r:IN_ZONE]->(:Zone), (t:Zone {id: '${cmd.targetId}'}) DELETE r CREATE (${heroId})-[:IN_ZONE]->(t) SET t.visited = true`);
        }
      } else if (cmd.type === "TAKE") {
        console.log(`  [${heroId} ⚡ MACRO]: :take ${cmd.targetId}`);
        if (expandCypher) {
          console.log(`    ↳ MATCH (${heroId}), (i:Entity {id: '${cmd.targetId}'})-[r:IN_ZONE]->(:Zone) DELETE r CREATE (${heroId})-[:CARRIES]->(i)`);
        }
      } else if (cmd.type === "UNLOCK") {
        console.log(`  [${heroId} ⚡ MACRO]: :unlock ${cmd.targetId}`);
        if (expandCypher) {
          console.log(`    ↳ MATCH (${heroId})-[:IN_ZONE]->()-[e:CONNECTS_TO]-(t:Zone {id: '${cmd.targetId}'}), (${heroId})-[:CARRIES]->(k) SET e.locked = false DETACH DELETE k`);
        }
      } else {
        console.log(`  [${heroId} ⚡ MUTATE]: ${cmd.type} -> ${cmd.label}`);
      }
    } else {
      console.log(`  -> [${heroId}] EXEC ${cmd.type}: ${cmd.label}`);
    }
    if (cmd.type === "TRADE" && cmd.payload?.recipientId) {
      return rpc({
        type: "EXEC",
        input: `:trade ${cmd.targetId} ${cmd.payload.recipientId}`,
        actorId: heroId,
      });
    }
    if (cmd.type === "MOVE") {
      return rpc({
        type: "EXEC",
        input: `:move ${cmd.targetId}`,
        actorId: heroId,
      });
    }
    if (cmd.type === "TAKE") {
      return rpc({
        type: "EXEC",
        input: `:take ${cmd.targetId}`,
        actorId: heroId,
      });
    }
    if (cmd.type === "UNLOCK") {
      return rpc({
        type: "EXEC",
        input: `:unlock ${cmd.targetId}`,
        actorId: heroId,
      });
    }
    return rpc({ type: "COMMAND", command: cmd });
  };

  let heroTrait = "";
  try {
    const heroInfoRes = await rpc({
      type: "CYPHER",
      cypher: `MATCH (h:Hero {id: '${heroId}'}) RETURN h.trait AS trait`,
    });
    heroTrait = String(heroInfoRes.rows?.[0]?.[0] ?? heroInfoRes.rows?.[0]?.trait ?? "");
  } catch {}

  let steps = 0;
  while (steps++ < 600) {
    const stateMsg = await rpc({ type: "OBSERVE", heroId });
    if (stateMsg.escaped) {
      console.log(`[${heroId}] Escaped in ${steps - 1} steps!`);
      break;
    }

    const room: RoomState = stateMsg.room;
    const cmds = room.commands.filter((c) => !c.disabled);
    const hasKey = room.inventory.some((i) => i.kind === "item");
    if (!showCypher) {
      console.log(
        `[${heroId}] step=${steps} zone=${room.zone.id} inv=[${room.inventory.map((i) => i.name).join(",")}] cmds=[${cmds.map((c) => c.type).join(",")}]`
      );
    }

    // 1. Grab any item in the current room or unlock any adjacent door
    const immediate = cmds.find((c) => c.type === "TAKE" || c.type === "UNLOCK");
    if (immediate) {
      await dispatch(immediate);
      await Bun.sleep(stepDelayMs);
      continue;
    }

    // 2. Query global graph topology + unmet [:WANTS] + uncollected items
    const topologyRes = await rpc(
      {
        type: "CYPHER",
        cypher: `
          MATCH (a:Zone)-[c:CONNECTS_TO]->(b:Zone)
          RETURN a.id AS from, b.id AS to, c.locked AS locked, c.lockType AS lockType
        `,
      }
    );
    if (showCypher && steps === 1) {
      console.log(`  [${heroId} ⚡ CYPHER]: MATCH (a:Zone)-[:CONNECTS_TO]->(b:Zone) -> Queried Relate topology`);
    }
    const edges: GraphEdge[] = topologyRes.rows.map((r: any) =>
      Array.isArray(r)
        ? { from: r[0], to: r[1], locked: Boolean(r[2]), lockType: r[3] ? String(r[3]) : undefined }
        : { from: r.from, to: r.to, locked: Boolean(r.locked), lockType: r.lockType ? String(r.lockType) : undefined }
    );

    const goalsRes = await rpc(
      {
        type: "CYPHER",
        cypher: `
          OPTIONAL MATCH (needy:Hero)-[:WANTS]->(req:Entity)
          WHERE NOT (needy)-[:CARRIES]->(req)
          OPTIONAL MATCH (needy)-[:IN_ZONE]->(nz:Zone)
          OPTIONAL MATCH (item:Entity {kind: 'item'})-[:IN_ZONE]->(iz:Zone)
          OPTIONAL MATCH (exit:Zone {isExit: true})
          RETURN collect(DISTINCT { needyId: needy.id, needyZone: nz.id, reqId: req.id }) AS wants,
                 collect(DISTINCT iz.id) AS itemZones,
                 collect(DISTINCT exit.id) AS exitZones
        `,
      }
    );

    const gRow = goalsRes.rows[0] ?? {};
    const wants: Array<{ needyId: string; needyZone: string; reqId: string }> =
      (Array.isArray(gRow) ? gRow[0] : gRow.wants)?.filter((w: any) => w?.needyId) ?? [];
    const itemZones = new Set<string>(
      (Array.isArray(gRow) ? gRow[1] : gRow.itemZones)?.filter(Boolean) ?? []
    );
    const exitZones = new Set<string>(
      (Array.isArray(gRow) ? gRow[2] : gRow.exitZones)?.filter(Boolean) ?? []
    );

    // 3. If carrying an item a teammate wants: TRADE if co-located, else walk to teammate
    const carriedIds = new Set(room.inventory.map((i) => i.id));
    const delivery = wants.find((w) => carriedIds.has(w.reqId));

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
        await dispatch(tradeCmd);
        await Bun.sleep(stepDelayMs);
        continue;
      }
      nextZoneId = nextStepToward(room.zone.id, new Set([delivery.needyZone]), edges, hasKey, heroTrait);
    } else if (itemZones.size > 0) {
      // 4. Head toward uncollected keys/potions on the floor
      nextZoneId = nextStepToward(room.zone.id, itemZones, edges, hasKey, heroTrait);
    } else {
      // 5. All items collected -> converge on the Exit Sanctum!
      nextZoneId = nextStepToward(room.zone.id, exitZones, edges, hasKey, heroTrait);
    }

    if (nextZoneId) {
      const moveCmd = cmds.find((c) => c.type === "MOVE" && c.targetId === nextZoneId);
      if (moveCmd) {
        await dispatch(moveCmd);
      }
    }

    await Bun.sleep(stepDelayMs);
  }

  if (steps >= 600) {
    throw new Error(`[${heroId}] Max steps reached without escape`);
  }

  ws.close();
}

if (import.meta.main) {
  function getCliArg(names: string[]): string | undefined {
    for (let i = 0; i < Bun.argv.length; i++) {
      const arg = Bun.argv[i];
      for (const name of names) {
        if (arg === name && i + 1 < Bun.argv.length) return Bun.argv[i + 1];
        if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
      }
    }
    return undefined;
  }

  const urlArg = getCliArg(["--url", "-u"]);
  const portArg = getCliArg(["--port", "-p"]);
  const wsUrl = urlArg ?? (portArg ? `ws://localhost:${portArg}/ws` : (Bun.env.DUNGEON_WS_URL ?? "ws://localhost:3000/ws"));
  const seed = getCliArg(["--seed", "-s", "--level", "-l"]) ?? Bun.env.SEED;
  const roomsArg = getCliArg(["--rooms", "-r"]) ?? Bun.env.ROOMS;
  const rooms = roomsArg ? Number(roomsArg) : undefined;

  let cypherFile = getCliArg(["--cypher-file", "--file", "-f"]) ?? Bun.env.CYPHER_FILE;
  if (!cypherFile) {
    const idx = Bun.argv.indexOf("--cypher");
    if (idx !== -1 && idx + 1 < Bun.argv.length) {
      const nextArg = Bun.argv[idx + 1];
      if (!nextArg.startsWith("-") && (nextArg.endsWith(".cypher") || (await import("node:fs")).existsSync(nextArg))) {
        cypherFile = nextArg;
      }
    }
  }

  const explicitIds = Bun.env.HERO_IDS?.split(",").map((s) => s.trim()).filter(Boolean);
  const showCypher = Boolean(Bun.env.CYPHER || Bun.argv.includes("--cypher") || Bun.argv.includes("--expand"));
  const expandCypher = Boolean(Bun.env.EXPAND || Bun.argv.includes("--expand"));
  const modeTag = expandCypher ? " [Mode: Cypher AST Expansion]" : showCypher ? " [Mode: In-Graph Macro Telemetry]" : "";

  const stepArg = getCliArg(["--step", "-s", "--delay", "-d"]);
  const stepDelay = stepArg
    ? parseDurationMs(stepArg, 650)
    : (Bun.env.STEP_DELAY_MS ? parseDurationMs(Bun.env.STEP_DELAY_MS, 650) : 650);
  const s = (stepDelay / 1000).toFixed(2).replace(/\.?0+$/, "");

  // Direct in-memory solve without any network server
  if (Bun.argv.includes("--direct") || Bun.argv.includes("--in-memory")) {
    const fs = await import("node:fs");
    const { solveDungeon } = await import("../src/kernel/swarm-solver");
    const { RelateWasmDriver } = await import("../src/db/relate-driver");
    const { DungeonRepository } = await import("../src/db/queries");
    const { kernelToCypher } = await import("../src/kernel");
    const { DungeonBus } = await import("../src/bus");
    const { generateDungeon } = await import("../src/gen/layout");
    const { dungeonToCypher } = await import("../src/gen/to-cypher");

    let cypher: string;
    let levelName = seed ?? "floor-01";
    if (cypherFile && fs.existsSync(cypherFile)) {
      cypher = fs.readFileSync(cypherFile, "utf-8");
      const m = cypherFile.match(/([^\/\\]+?)(?:\.cypher)?$/);
      if (m) levelName = m[1]!;
    } else {
      cypher = dungeonToCypher(generateDungeon(levelName, rooms ?? 8));
    }

    const driver = await RelateWasmDriver.create(`${cypher}\n${kernelToCypher()}`);
    const bus = new DungeonBus();
    const repo = new DungeonRepository(driver, bus);

    console.log(`Solving ${levelName} directly in-memory via Relate WASM [Step delay: ${stepDelay}ms]...`);
    const result = await solveDungeon(repo, driver, bus, {
      stepDelayMs: stepDelay,
      showCypher,
      expandCypher,
      onLog: (msg) => console.log(msg),
    });

    if (result.escaped) {
      console.log(`All swarm agents escaped in ${result.rounds} rounds (${result.totalSteps} steps)!`);
      process.exit(0);
    } else {
      console.error(`Swarm solve failed: ${result.error ?? "Could not escape"}`);
      process.exit(1);
    }
  }

  // WebSocket Server Setup with retry
  const { ws: setupWs, pending: setupPending } = await connectWsWithRetry(wsUrl, 40, 250);

  const setupRpc = (payload: Record<string, unknown>): Promise<any> => {
    const reqId = `setup-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve, reject) => {
      setupPending.set(reqId, (msg) =>
        msg.type === "ERROR" ? reject(new Error(msg.message)) : resolve(msg)
      );
      setupWs.send(JSON.stringify({ ...payload, reqId }));
    });
  };

  // 1. Optional: reset/load a specific level on the server before running
  if (seed || cypherFile) {
    const fs = await import("node:fs");
    const cypher = cypherFile ? fs.readFileSync(cypherFile, "utf-8") : undefined;
    const loaded = await setupRpc({ type: "LOAD_LEVEL", seed, rooms, cypher });
    console.log(`Loaded level (${loaded.roster?.length ?? 0} heroes)`);
  }

  // 2. Discover hero IDs if not explicitly provided
  let heroIds = explicitIds ?? [];
  if (heroIds.length === 0) {
    const res = await setupRpc({
      type: "CYPHER",
      cypher: "MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id",
    });
    heroIds = res.rows.map((r: any) => (Array.isArray(r) ? r[0] : r.id));
  }

  setupWs.close();

  // 3. Launch the autonomous swarm
  console.log(`Launching swarm for [${heroIds.join(", ")}] -> ${wsUrl} [Step delay: ${stepDelay}ms (${s}s)]${modeTag}`);
  await Promise.all(heroIds.map((id) => runHeroAgent(wsUrl, id, { stepDelayMs: stepDelay, showCypher, expandCypher })));
  console.log("All swarm agents escaped!");
  process.exit(0);
}
