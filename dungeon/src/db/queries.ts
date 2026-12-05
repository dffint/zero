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
  type: string;
  locked: boolean;
  dx: number;
  dy: number;
}

export interface RoomEntity {
  id: string;
  name: string;
  kind: "npc" | "prop";
  glb: string;
  state: string;
  slot: string;
}

export interface RoomState {
  zone: Zone;
  exits: RoomExit[];
  entities: RoomEntity[];
}

export class DungeonRepository {
  constructor(
    private driver: GraphDriver,
    private bus: DungeonBus,
    private playerId = "player"
  ) {}

  async getRoomState(): Promise<RoomState> {
    const cypher = `
      MATCH (p:Player {id: $playerId})-[:IN_ZONE]->(z:Zone)
      OPTIONAL MATCH (z)-[exit:CONNECTS_TO]-(next:Zone)
      OPTIONAL MATCH (e:Entity)-[loc:IN_ZONE]->(z)
      RETURN z.id AS id,
             z.name AS name,
             z.x AS x,
             z.y AS y,
             z.width AS width,
             z.depth AS depth,
             z.biome AS biome,
             collect(DISTINCT {
               targetId: next.id,
               type: exit.type,
               locked: exit.locked,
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
             }) AS entities
    `;

    const rows = await this.driver.query<Record<string, unknown>>(cypher, {
      playerId: this.playerId,
    });

    const row = rows[0];
    if (!row) throw new Error(`Player '${this.playerId}' not found in any Zone`);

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
        }
      : {
          id: String(row.id),
          name: String(row.name),
          x: Number(row.x),
          y: Number(row.y),
          width: Number(row.width),
          depth: Number(row.depth),
          biome: String(row.biome ?? "stone"),
        };

    const rawExits = (isArr ? row[7] : row.exits) as RoomExit[] | undefined;
    const rawEntities = (isArr ? row[8] : row.entities) as RoomEntity[] | undefined;

    return {
      zone,
      exits: (rawExits ?? []).filter((x) => x && x.targetId != null),
      entities: (rawEntities ?? []).filter((e) => e && e.id != null),
    };
  }

  async movePlayer(targetZoneId: string): Promise<void> {
    const cypher = `
      MATCH (p:Player {id: $playerId})-[rel:IN_ZONE]->(:Zone)
      MATCH (target:Zone {id: $targetZoneId})
      DELETE rel
      CREATE (p)-[:IN_ZONE]->(target)
    `;

    await this.driver.query(cypher, {
      playerId: this.playerId,
      targetZoneId,
    });
    this.bus.emitStateChanged("player-moved");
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
}
