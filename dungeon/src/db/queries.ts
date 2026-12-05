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
      RETURN z AS zone,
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

    const rows = await this.driver.query<{
      zone: Zone;
      exits: RoomExit[];
      entities: RoomEntity[];
    }>(cypher, { playerId: this.playerId });

    const row = rows[0];
    if (!row) throw new Error(`Player '${this.playerId}' not found in any Zone`);

    return {
      zone: row.zone,
      // Filter out null records produced by OPTIONAL MATCH when a room has 0 exits/entities
      exits: (row.exits ?? []).filter((x) => x.targetId != null),
      entities: (row.entities ?? []).filter((e) => e.id != null),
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
