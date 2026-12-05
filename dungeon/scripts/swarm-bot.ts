import type { DungeonCommand, RoomState } from "../src/db/queries";

interface GraphEdge {
  from: string;
  to: string;
  locked: boolean;
}

// Pure BFS shortest-path step on the discovered Zone topology
function nextStepToward(
  startZoneId: string,
  goalZoneIds: Set<string>,
  edges: GraphEdge[],
  canUnlock = false
): string | null {
  if (goalZoneIds.has(startZoneId)) return null;

  const queue: Array<{ zone: string; firstStep: string | null }> = [
    { zone: startZoneId, firstStep: null },
  ];
  const seen = new Set<string>([startZoneId]);

  while (queue.length > 0) {
    const { zone, firstStep } = queue.shift()!;
    for (const e of edges) {
      if (e.locked && !canUnlock) continue;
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

export async function runHeroAgent(wsUrl: string, heroId: string, stepDelayMs = 150) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map<string, (msg: any) => void>();

  // Attach onmessage BEFORE awaiting open so zero frames are ever missed
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.reqId && pending.has(msg.reqId)) {
      const resolve = pending.get(msg.reqId)!;
      pending.delete(msg.reqId);
      resolve(msg);
    }
  };

  if (ws.readyState !== WebSocket.OPEN) {
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = (err) => reject(err);
    });
  }

  let seq = 0;
  const rpc = (payload: Record<string, unknown>): Promise<any> => {
    const reqId = `${heroId}-${++seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(reqId);
        reject(new Error(`[${heroId}] Timeout on ${payload.type} (${reqId})`));
      }, 3000);

      pending.set(reqId, (msg) => {
        clearTimeout(timer);
        if (msg.type === "ERROR") reject(new Error(`[${heroId}] Server error: ${msg.message}`));
        else resolve(msg);
      });

      ws.send(JSON.stringify({ ...payload, reqId }));
    });
  };

  const dispatch = async (cmd: DungeonCommand) => {
    console.log(`  -> [${heroId}] EXEC ${cmd.type}: ${cmd.label}`);
    return rpc({ type: "COMMAND", command: cmd });
  };

  let steps = 0;
  while (steps++ < 600) {
    const stateMsg = await rpc({ type: "OBSERVE", heroId });
    if (stateMsg.escaped) {
      console.log(`[${heroId}] Escaped in ${steps} steps!`);
      break;
    }

    const room: RoomState = stateMsg.room;
    const cmds = room.commands.filter((c) => !c.disabled);
    const hasKey = room.inventory.some((i) => i.kind === "item");
    console.log(
      `[${heroId}] step=${steps} zone=${room.zone.id} inv=[${room.inventory.map((i) => i.name).join(",")}] cmds=[${cmds.map((c) => c.type).join(",")}]`
    );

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
          RETURN a.id AS from, b.id AS to, c.locked AS locked
        `,
      }
    );
    const edges: GraphEdge[] = topologyRes.rows.map((r: any) =>
      Array.isArray(r) ? { from: r[0], to: r[1], locked: Boolean(r[2]) } : r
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
      nextZoneId = nextStepToward(room.zone.id, new Set([delivery.needyZone]), edges, hasKey);
    } else if (itemZones.size > 0) {
      // 4. Head toward uncollected keys/potions on the floor
      nextZoneId = nextStepToward(room.zone.id, itemZones, edges, hasKey);
    } else {
      // 5. All items collected -> converge on the Exit Sanctum!
      nextZoneId = nextStepToward(room.zone.id, exitZones, edges, hasKey);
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
  const wsUrl = Bun.env.DUNGEON_WS_URL ?? "ws://localhost:4000";
  const explicitIds = Bun.env.HERO_IDS?.split(",").map((s) => s.trim()).filter(Boolean);

  let heroIds = explicitIds ?? [];
  if (heroIds.length === 0) {
    // Auto-discover active heroes from the server's loaded level
    const probe = new WebSocket(wsUrl);
    await new Promise<void>((res) => (probe.onopen = () => res()));
    heroIds = await new Promise<string[]>((resolve) => {
      probe.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === "CYPHER_RESULT") {
          resolve(msg.rows.map((r: any) => (Array.isArray(r) ? r[0] : r.id)));
        }
      };
      probe.send(JSON.stringify({ type: "CYPHER", cypher: "MATCH (h:Hero) RETURN h.id AS id ORDER BY h.id" }));
    });
    probe.close();
  }

  console.log(`Launching swarm for heroes: [${heroIds.join(", ")}] -> ${wsUrl}`);
  await Promise.all(heroIds.map((id) => runHeroAgent(wsUrl, id, 120)));
  console.log("All swarm agents escaped!");
}
