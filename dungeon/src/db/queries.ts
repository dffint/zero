import type { DungeonBus } from "../bus";
import type { Zone } from "../gen/layout";

export interface GraphDriver {
  query<T = Record<string, unknown>>(
    cypher: string,
    params?: Record<string, unknown>
  ): Promise<T[]>;
}

export interface RoomExit {
  targetId: string;
  targetName?: string;
  type: string;
  locked: boolean;
  lockType?: string;
  trait?: string;
  dx: number;
  dy: number;
}

export interface RoomEntity {
  id: string;
  name: string;
  kind: "npc" | "prop" | "item";
  glb: string;
  state: string;
  slot: string;
  unlocks?: string;
}

export interface RoomState {
  zone: Zone;
  exits: RoomExit[];
  entities: RoomEntity[];
  inventory?: RoomEntity[];
  teammates: RoomEntity[];
  commands: DungeonCommand[];
}

export interface HeroRoster {
  id: string;
  name: string;
  zoneName: string;
  hp: number;
  maxHp: number;
  isActive: boolean;
  role?: string;
}

export type CommandType = "MOVE" | "UNLOCK" | "TAKE" | "INTERACT" | "DROP" | "TRADE";

export interface DungeonCommand {
  type: CommandType;
  label: string;
  actorId: string;
  targetId: string;
  disabled?: boolean;
  payload?: Record<string, unknown>;
}

export interface HeroSummary {
  id: string;
  name: string;
  role: string;
  zoneId: string;
  zoneName: string;
  hp: number;
  maxHp: number;
}

export interface MinimapState {
  currentId: string;
  zones: Array<{ id: string; x: number; y: number }>;
  links: Array<{ x1: number; y1: number; x2: number; y2: number; locked: boolean }>;
}

export class DungeonRepository {
  private activeHeroId: string;
  constructor(
    private driver: GraphDriver,
    private bus: DungeonBus,
    activeHeroId = "h0"
  ) {
    this.activeHeroId = activeHeroId;
  }

  getActiveHeroId(): string {
    return this.activeHeroId;
  }

  setDriver(driver: GraphDriver, initialHeroId = "h0"): void {
    this.driver = driver;
    this.activeHeroId = initialHeroId;
    this.bus.emitStateChanged("level-loaded");
  }

  setActiveHero(heroId: string, silent = false): void {
    this.activeHeroId = heroId;
    if (!silent) {
      this.bus.emitStateChanged("hero-switched");
    }
  }

  async getRoomState(heroId = this.activeHeroId): Promise<RoomState> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone)
      OPTIONAL MATCH (z)-[exit:CONNECTS_TO]-(next:Zone)
      OPTIONAL MATCH (e:Entity)-[loc:IN_ZONE]->(z)
      OPTIONAL MATCH (ally:Hero)-[allyLoc:IN_ZONE]->(z) WHERE ally.id <> $heroId
      OPTIONAL MATCH (h)-[:WANTS]->(req:Entity) WHERE NOT (h)-[:CARRIES]->(req)
      RETURN z.id AS id,
             z.name AS name,
             z.x AS x,
             z.y AS y,
             z.width AS width,
             z.depth AS depth,
             z.biome AS biome,
             z.isExit AS isExit,
             collect(DISTINCT {
               targetId: next.id,
               targetName: next.name,
               type: exit.type,
               locked: exit.locked,
               lockType: exit.lockType,
               trait: exit.trait,
               dx: next.x - z.x,
               dy: next.y - z.y
             }) AS exits,
             collect(DISTINCT {
               id: e.id,
               name: e.name,
               kind: e.kind,
               glb: e.glb,
               state: e.state,
               slot: loc.slot
             }) AS entities,
             collect(DISTINCT {
               id: ally.id,
               name: ally.name,
               kind: 'npc',
               glb: ally.glb,
               state: ally.role,
               slot: allyLoc.slot
             }) AS teammates,
             collect(DISTINCT req.name) AS unmetWants,
             h.trait AS trait
    `;

    const rows = await this.driver.query<Record<string, unknown>>(cypher, {
      heroId,
    });

    let row = rows[0];
    if (!row) {
      const roster = await this.getTeamRoster();
      if (roster.length > 0 && roster[0]!.id !== heroId) {
        this.activeHeroId = roster[0]!.id;
        return this.getRoomState(this.activeHeroId);
      }
      throw new Error(`Hero '${heroId}' not found in any Zone`);
    }

    // Support both keyed object rows ({ id, name, ... }) and positional array rows ([id, name, ...])
    const isArr = Array.isArray(row);
    const zone: Zone = isArr
      ? {
          id: String(row[0]),
          name: String(row[1]),
          x: Number(row[2]),
          y: Number(row[3]),
          width: Number(row[4]),
          depth: Number(row[5]),
          biome: String(row[6] ?? "stone"),
          isExit: Boolean(row[7]),
        }
      : {
          id: String(row.id),
          name: String(row.name),
          x: Number(row.x),
          y: Number(row.y),
          width: Number(row.width),
          depth: Number(row.depth),
          biome: String(row.biome ?? "stone"),
          isExit: Boolean(row.isExit),
        };

    const rawExits = (isArr ? row[8] : row.exits) as RoomExit[] | undefined;
    const rawEntities = (isArr ? row[9] : row.entities) as RoomEntity[] | undefined;
    const rawTeammates = (isArr ? row[10] : row.teammates) as RoomEntity[] | undefined;
    const rawUnmetWants = (isArr ? row[11] : row.unmetWants) as string[] | undefined;
    const unmetWants = (rawUnmetWants ?? []).filter(Boolean);
    const heroTrait = String(isArr ? row[12] ?? "" : (row.trait as string) ?? "");

    const inventory = await this.getInventory(heroId);

    const QUADRANT_SLOTS = ["north_east", "south_west", "north_west", "south_east"] as const;
    const teammates = (rawTeammates ?? [])
      .filter((t) => t && t.id != null)
      .map((t, idx) => ({
        ...t,
        slot: t.slot === "center" ? QUADRANT_SLOTS[idx % QUADRANT_SLOTS.length]! : t.slot,
      }));

    const commands: DungeonCommand[] = [];
    for (const exit of (rawExits ?? [])) {
      if (!exit || !exit.targetId) continue;
      const targetDisplayName = exit.targetName || exit.targetId;
      if (exit.locked) {
        const canTraitBypass =
          (heroTrait === "heavy" && (exit.lockType === "heavy_grate" || exit.lockType === "pipe_valve")) ||
          (heroTrait === "lockpick" && (exit.lockType === "padlock" || exit.lockType === "cage_lock" || exit.lockType === "safe_dial"));

        const hasMatchingKey = exit.lockType
          ? inventory.some((i) => i.unlocks === exit.lockType || (!i.unlocks && (i.kind === "item" || i.glb === "key.glb")))
          : inventory.some((i) => i.kind === "item" || i.glb === "key.glb");

        const canUnlock = canTraitBypass || hasMatchingKey;
        commands.push({
          type: "UNLOCK",
          label: `Unlock ${targetDisplayName}`,
          actorId: heroId,
          targetId: exit.targetId,
          disabled: !canUnlock,
        });
      } else {
        const disabled = unmetWants.length > 0;
        commands.push({
          type: "MOVE",
          label: disabled
            ? `Move to ${targetDisplayName} [Needs ${unmetWants.join(", ")}]`
            : `Move to ${targetDisplayName}`,
          actorId: heroId,
          targetId: exit.targetId,
          payload: { dx: exit.dx, dy: exit.dy },
          disabled,
        });
      }
    }
    for (const e of (rawEntities ?? [])) {
      if (!e?.id) continue;
      if (e.kind === "item") {
        commands.push({
          type: "TAKE",
          label: `Take: ${e.name}`,
          actorId: heroId,
          targetId: e.id,
        });
      } else {
        commands.push({
          type: "INTERACT",
          label: `Interact: ${e.name} (${e.state})`,
          actorId: heroId,
          targetId: e.id,
        });
      }
    }

    return {
      zone,
      exits: (rawExits ?? []).filter((x) => x && x.targetId != null),
      entities: (rawEntities ?? []).filter((e) => e && e.id != null),
      inventory,
      teammates,
      commands,
    };
  }

  async movePlayer(targetZoneId: string, moveDir?: { dx: number; dy: number }): Promise<void> {
    const cypher = `
      MATCH (h:Hero {id: $activeHeroId})-[rel:IN_ZONE]->(:Zone)
      MATCH (target:Zone {id: $targetZoneId})
      DELETE rel
      CREATE (h)-[:IN_ZONE]->(target)
      SET target.visited = true
    `;

    await this.driver.query(cypher, {
      activeHeroId: this.activeHeroId,
      targetZoneId,
    });
    this.bus.emitStateChanged("player-moved", moveDir);
  }

  async getMinimapState(heroId = this.activeHeroId): Promise<MinimapState> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(current:Zone)
      MATCH (z:Zone) WHERE z.visited = true
      OPTIONAL MATCH (z)-[c:CONNECTS_TO]-(neighbor:Zone) WHERE neighbor.visited = true
      RETURN current.id AS currentId,
             collect(DISTINCT { id: z.id, x: z.x, y: z.y }) AS zones,
             collect(DISTINCT { x1: z.x, y1: z.y, x2: neighbor.x, y2: neighbor.y, locked: c.locked }) AS links
    `;

    const rows = await this.driver.query<Record<string, unknown>>(cypher, {
      heroId,
    });

    let row = rows[0];
    if (!row) {
      const roster = await this.getTeamRoster();
      if (roster.length > 0 && roster[0]!.id !== heroId) {
        this.activeHeroId = roster[0]!.id;
        return this.getMinimapState(this.activeHeroId);
      }
      throw new Error(`Minimap state unavailable for '${heroId}'`);
    }

    const isArr = Array.isArray(row);
    const currentId = String(isArr ? row[0] : row.currentId);
    const rawZones = (isArr ? row[1] : row.zones) as MinimapState["zones"] | undefined;
    const rawLinks = (isArr ? row[2] : row.links) as MinimapState["links"] | undefined;

    return {
      currentId,
      zones: (rawZones ?? []).filter((z) => z && z.id != null),
      links: (rawLinks ?? []).filter((l) => l && l.x2 != null),
    };
  }

  async getInventory(heroId = this.activeHeroId): Promise<RoomEntity[]> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[:CARRIES]->(item:Entity)
      RETURN item.id AS id, item.name AS name, item.kind AS kind, item.glb AS glb, item.state AS state, item.unlocks AS unlocks
    `;
    const rows = await this.driver.query<Record<string, unknown>>(cypher, {
      heroId,
    });

    return rows.map((row) =>
      Array.isArray(row)
        ? { id: String(row[0]), name: String(row[1]), kind: row[2] as RoomEntity["kind"], glb: String(row[3]), state: String(row[4]), slot: "", unlocks: row[5] ? String(row[5]) : undefined }
        : { id: String(row.id), name: String(row.name), kind: row.kind as RoomEntity["kind"], glb: String(row.glb), state: String(row.state), slot: "", unlocks: row.unlocks ? String(row.unlocks) : undefined }
    );
  }

  async takeItem(heroId: string, itemId: string): Promise<void> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})
      MATCH (item:Entity {id: $itemId})-[rel:IN_ZONE]->(:Zone)
      DELETE rel
      CREATE (h)-[:CARRIES]->(item)
      SET item.state = 'carried'
    `;
    await this.driver.query(cypher, { heroId, itemId });
    this.bus.emitStateChanged("item-taken");
  }

  async unlockExit(heroId: string, targetZoneId: string): Promise<void> {
    const infoRows = await this.driver.query<Record<string, unknown>>(`
      MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone)-[exit:CONNECTS_TO]-(target:Zone {id: $targetZoneId})
      RETURN h.trait AS trait, exit.lockType AS lockType
    `, { heroId, targetZoneId });

    const info = infoRows[0];
    const isArr = Array.isArray(info);
    const trait = String(isArr ? info[0] ?? "" : info?.trait ?? "");
    const lockType = String(isArr ? info[1] ?? "" : info?.lockType ?? "");

    const canTraitBypass =
      (trait === "heavy" && (lockType === "heavy_grate" || lockType === "pipe_valve")) ||
      (trait === "lockpick" && (lockType === "padlock" || lockType === "cage_lock" || lockType === "safe_dial"));

    if (canTraitBypass) {
      const cypher = `
        MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone)-[exit:CONNECTS_TO]-(target:Zone {id: $targetZoneId})
        SET exit.locked = false
        RETURN count(exit) AS unlocked
      `;
      await this.driver.query(cypher, { heroId, targetZoneId });
    } else {
      const cypher = `
        MATCH (h:Hero {id: $heroId})-[:IN_ZONE]->(z:Zone)-[exit:CONNECTS_TO]-(target:Zone {id: $targetZoneId})
        MATCH (h)-[:CARRIES]->(key:Entity)
        WHERE key.kind = 'item' OR key.glb = 'key.glb'
        WITH exit, key LIMIT 1
        SET exit.locked = false
        DETACH DELETE key
        RETURN count(exit) AS unlocked
      `;
      await this.driver.query(cypher, { heroId, targetZoneId });
    }
    this.bus.emitStateChanged("door-unlocked");
  }

  async interactEntity(entityId: string): Promise<void> {
    const cypher = `
      MATCH (e:Entity {id: $entityId})
      SET e.state = CASE
        WHEN e.state = 'closed' THEN 'open'
        WHEN e.state = 'idle' THEN 'alert'
        ELSE 'interacted'
      END
    `;

    await this.driver.query(cypher, { entityId });
    this.bus.emitStateChanged("entity-interacted");
  }

  async getTeamRoster(): Promise<HeroRoster[]> {
    const cypher = `
      MATCH (h:Hero)
      OPTIONAL MATCH (h)-[:IN_ZONE]->(z:Zone)
      RETURN h.id AS id, h.name AS name, coalesce(z.name, 'Unknown') AS zoneName, h.hp AS hp, h.maxHp AS maxHp, h.role AS role, h.id = $activeHeroId AS isActive
    `;
    const rows = await this.driver.query<Record<string, unknown>>(cypher, { activeHeroId: this.activeHeroId });
    return rows.map(row => {
      const isArr = Array.isArray(row);
      return {
        id: String(isArr ? row[0] : row.id),
        name: String(isArr ? row[1] : row.name),
        zoneName: String(isArr ? row[2] : row.zoneName),
        hp: Number(isArr ? row[3] : row.hp),
        maxHp: Number(isArr ? row[4] : row.maxHp),
        role: isArr ? String(row[5]) : (row.role as string | undefined),
        isActive: Boolean(isArr ? row[6] : row.isActive),
      };
    });
  }

  async setActiveHero(heroId: string): Promise<void> {
    this.activeHeroId = heroId;
    this.bus.emitStateChanged("hero-switched");
  }

  async executeCommand(cmd: DungeonCommand): Promise<void> {
    switch (cmd.type) {
      case "MOVE":
        await this.moveHero(cmd.actorId, cmd.targetId, cmd.payload as { dx: number; dy: number } | undefined);
        break;
      case "UNLOCK":
        await this.unlockExit(cmd.actorId, cmd.targetId);
        break;
      case "TAKE":
        await this.takeItem(cmd.actorId, cmd.targetId);
        break;
      case "INTERACT":
        await this.interactEntity(cmd.targetId);
        break;
      case "DROP":
        await this.dropItem(cmd.actorId, cmd.targetId);
        break;
      case "TRADE":
        await this.tradeItem(
          cmd.actorId,
          cmd.targetId,
          String(cmd.payload?.recipientId ?? "")
        );
        break;
    }
    this.bus.emitStateChanged("command-executed", {
      actorId: cmd.actorId,
      summary: `[${cmd.actorId}] ${cmd.label}`,
    });
  }

  private async moveHero(heroId: string, targetZoneId: string, moveDir?: { dx: number; dy: number }): Promise<void> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[rel:IN_ZONE]->(:Zone)
      MATCH (target:Zone {id: $targetZoneId})
      DELETE rel
      CREATE (h)-[:IN_ZONE {slot: 'center'}]->(target)
      SET target.visited = true
    `;
    await this.driver.query(cypher, { heroId, targetZoneId });
    this.bus.emitStateChanged("player-moved", moveDir);
  }

  async dropItem(heroId: string, itemId: string): Promise<void> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[rel:CARRIES]->(item:Entity {id: $itemId})
      MATCH (h)-[:IN_ZONE]->(z:Zone)
      DELETE rel
      CREATE (item)-[:IN_ZONE {slot: 'south_west'}]->(z)
      SET item.state = 'floor'
    `;
    await this.driver.query(cypher, { heroId, itemId });
    this.bus.emitStateChanged("item-dropped");
  }

  async tradeItem(heroId: string, itemId: string, recipientId: string): Promise<void> {
    const cypher = `
      MATCH (h:Hero {id: $heroId})-[rel:CARRIES]->(item:Entity {id: $itemId})
      MATCH (h)-[:IN_ZONE]->(z:Zone)<-[:IN_ZONE]-(recipient:Hero {id: $recipientId})
      DELETE rel
      CREATE (recipient)-[:CARRIES]->(item)
    `;
    await this.driver.query(cypher, { heroId, itemId, recipientId });
    this.bus.emitStateChanged("item-traded");
  }

  async checkLevelEscaped(): Promise<boolean> {
    const cypher = `
      MATCH (h:Hero)-[:IN_ZONE]->(z:Zone)
      RETURN count(h) AS totalHeroes,
             sum(CASE WHEN z.isExit = true THEN 1 ELSE 0 END) AS escapedHeroes
    `;
    const rows = await this.driver.query<Record<string, unknown>>(cypher);
    const row = rows[0];
    if (!row) return false;

    const isArr = Array.isArray(row);
    const total = Number(isArr ? row[0] : row.totalHeroes);
    const escaped = Number(isArr ? row[1] : row.escapedHeroes);
    return total > 0 && total === escaped;
  }
}
