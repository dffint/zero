// scripts/zoo2dungeon/compiler.ts
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import { RelateWasmDriver } from "../../dungeon/src/db/relate-driver";
import { embedZonesInCardinalGrid, type PlacedZone, type ZooConnection, type ZooZone } from "./layout";
import {
  resolveHeroGlb,
  resolveItemGlb,
  sanitizeId,
  type DungeonCarry,
  type DungeonConnection,
  type DungeonEntity,
  type DungeonHero,
  type DungeonWant,
} from "./mapper";
import { validateDungeonLevel, type ValidationResult } from "./validator";

export interface TranspileOptions {
  levelId?: number | string;
  title?: string;
  registerManifest?: boolean;
  manifestPath?: string;
  outputPath?: string;
}

export interface TranspileResult {
  levelId: string | number;
  title: string;
  cypher: string;
  manifestEntry: Record<string, unknown>;
  validation: ValidationResult;
  zones: PlacedZone[];
  heroes: DungeonHero[];
  entities: DungeonEntity[];
}

function esc(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function transpileZooToDungeon(
  zooCypherText: string,
  options: TranspileOptions = {}
): Promise<TranspileResult> {
  // 1. Ingest Zoo Cypher into an in-memory Relate WASM instance
  const driver = await RelateWasmDriver.create(zooCypherText);

  // 2. Query Level Metadata
  const levelRows = await driver.query<Record<string, unknown>>(
    "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par"
  );
  const rawLvl = levelRows[0] || {};
  const lvlId = options.levelId ?? (rawLvl.id !== undefined ? String(rawLvl.id) : "11");
  const lvlTitle = options.title ?? (rawLvl.title !== undefined ? String(rawLvl.title) : `Zoo Floor ${lvlId}`);

  // 3. Query Zones
  const zoneRows = await driver.query<Record<string, unknown>>(
    "MATCH (z:Zone) RETURN id(z) AS id, z.name AS name, z.gx AS gx, z.gy AS gy, z.isExit AS isExit, z.emoji AS emoji"
  );
  const zooZones: ZooZone[] = zoneRows.map((r, idx) => ({
    id: r.id as number | string,
    alias: `z${idx}`,
    name: String(r.name || `Zone ${idx}`),
    gx: r.gx !== undefined ? Number(r.gx) : undefined,
    gy: r.gy !== undefined ? Number(r.gy) : undefined,
    isExit: Boolean(r.isExit),
    emoji: r.emoji as string | undefined,
  }));

  // 4. Query Connections
  const connRows = await driver.query<Record<string, unknown>>(
    "MATCH (z1:Zone)-[c:CONNECTS_TO]->(z2:Zone) RETURN id(z1) AS fromId, id(z2) AS toId, c.locked AS locked, c.lockType AS lockType, c.trait AS trait"
  );
  const zooConns: ZooConnection[] = connRows.map((r) => ({
    from: r.fromId as number | string,
    to: r.toId as number | string,
    locked: Boolean(r.locked),
    lockType: r.lockType as string | undefined,
    trait: r.trait as string | undefined,
  }));

  // 5. Run Cardinal Grid Layout Embedder
  const placedMap = embedZonesInCardinalGrid(zooZones, zooConns);
  const placedZones = Array.from(placedMap.values());

  // 6. Query Animals & Positions
  const animalRows = await driver.query<Record<string, unknown>>(`
    MATCH (a:Animal)
    OPTIONAL MATCH (a)-[:IN_ZONE]->(z:Zone)
    RETURN id(a) AS id, a.name AS name, a.species AS species, a.trait AS trait, id(z) AS zoneId
  `);

  const heroes: DungeonHero[] = animalRows.map((r, idx) => {
    const rawName = String(r.name || `Hero ${idx}`);
    const resolved = resolveHeroGlb(rawName, r.species as string, r.trait as string);
    const placedZone = placedMap.get(r.zoneId as number | string) || placedZones[0];
    return {
      id: `h${idx}`,
      name: rawName,
      role: resolved.role,
      trait: (r.trait as string) || undefined,
      glb: resolved.glb,
      hp: 20,
      maxHp: 20,
      zoneId: placedZone.dungeonId,
      slot: "center",
    };
  });

  // 7. Query Items & Positions
  const itemRows = await driver.query<Record<string, unknown>>(`
    MATCH (i:Item)
    OPTIONAL MATCH (i)-[:IN_ZONE]->(z1:Zone)
    OPTIONAL MATCH (c:Container)-[:CARRIES]->(i), (c)-[:IN_ZONE]->(z2:Zone)
    OPTIONAL MATCH (a:Animal)-[:CARRIES]->(i)
    RETURN id(i) AS id, i.name AS name, i.unlocks AS unlocks, coalesce(id(z1), id(z2)) AS zoneId, id(a) AS carrierAnimalId
  `);

  const animalIdToHero = new Map<number | string, DungeonHero>();
  animalRows.forEach((r, idx) => {
    animalIdToHero.set(r.id as number | string, heroes[idx]!);
  });

  const itemIdToDungeonId = new Map<number | string, string>();
  let keyCount = 0;

  const entities: DungeonEntity[] = itemRows.map((r) => {
    const rawName = String(r.name || "Item");
    const unlocks = r.unlocks as string | undefined;
    const resolved = resolveItemGlb(rawName, unlocks);

    const dId =
      resolved.idPrefix === "k"
        ? `k${keyCount++}`
        : `item_${sanitizeId(rawName)}`;

    itemIdToDungeonId.set(r.id as number | string, dId);

    const placedZone = placedMap.get(r.zoneId as number | string);
    const carrierHero = r.carrierAnimalId ? animalIdToHero.get(r.carrierAnimalId as number | string) : undefined;

    return {
      id: dId,
      name: rawName,
      kind: "item",
      glb: resolved.glb,
      state: carrierHero ? "carried" : "floor",
      zoneId: placedZone?.dungeonId,
      unlocks: unlocks || undefined,
      slot: "south_west",
      carriedBy: carrierHero?.id,
    };
  });

  // 8. Query Containers (if any)
  const containerRows = await driver.query<Record<string, unknown>>(`
    MATCH (c:Container)
    OPTIONAL MATCH (c)-[:IN_ZONE]->(z:Zone)
    RETURN id(c) AS id, c.name AS name, c.locked AS locked, id(z) AS zoneId
  `);
  let containerCount = 0;
  for (const c of containerRows) {
    const rawName = String(c.name || "Chest");
    const placedZone = placedMap.get(c.zoneId as number | string);
    entities.push({
      id: `p${containerCount++}`,
      name: rawName,
      kind: "prop",
      glb: "chest.glb",
      state: c.locked ? "closed" : "open",
      zoneId: placedZone?.dungeonId,
      slot: "north_east",
    });
  }

  // 9. Query Wants
  const wantRows = await driver.query<Record<string, unknown>>(`
    MATCH (a:Animal)-[:WANTS]->(i:Item)
    RETURN id(a) AS animalId, id(i) AS itemId
  `);
  const wants: DungeonWant[] = wantRows
    .map((r) => {
      const hero = animalIdToHero.get(r.animalId as number | string);
      const itemDId = itemIdToDungeonId.get(r.itemId as number | string);
      if (hero && itemDId) {
        return { heroId: hero.id, itemId: itemDId };
      }
      return null;
    })
    .filter(Boolean) as DungeonWant[];

  // 10. Query Carries
  const carryRows = await driver.query<Record<string, unknown>>(`
    MATCH (a:Animal)-[:CARRIES]->(i:Item)
    RETURN id(a) AS animalId, id(i) AS itemId
  `);
  const carries: DungeonCarry[] = carryRows
    .map((r) => {
      const hero = animalIdToHero.get(r.animalId as number | string);
      const itemDId = itemIdToDungeonId.get(r.itemId as number | string);
      if (hero && itemDId) {
        return { heroId: hero.id, itemId: itemDId };
      }
      return null;
    })
    .filter(Boolean) as DungeonCarry[];

  // 11. Map Connections
  const connections: DungeonConnection[] = zooConns.map((c) => {
    const srcPlaced = placedMap.get(c.from)!;
    const dstPlaced = placedMap.get(c.to)!;
    return {
      from: srcPlaced.dungeonId,
      to: dstPlaced.dungeonId,
      type: c.locked ? "wooden_door" : "archway",
      locked: c.locked,
      lockType: c.lockType,
      trait: c.trait,
    };
  });

  // 12. Run Validator
  const validation = validateDungeonLevel(placedZones, connections, heroes, entities, wants);

  // 13. Assemble Formatted Cypher Output
  const startingZoneIds = new Set(heroes.map((h) => h.zoneId));
  const lines: string[] = [
    `// ==============================================================================`,
    `// Generated by Zoo2Dungeon Multiverse Transpiler | Level ${lvlId}: ${lvlTitle}`,
    `// Transpiled from Zoo Escape into 3D Dungeon Crawler with In-Graph Relate Schemas`,
    `// ==============================================================================`,
    `MATCH (n) DETACH DELETE n;\n`,
  ];

  // Zones
  for (const z of placedZones) {
    const visited = startingZoneIds.has(z.dungeonId);
    lines.push(
      `CREATE (${z.dungeonId}:Zone {id: '${esc(z.dungeonId)}', name: '${esc(z.name)}', x: ${z.x}, y: ${z.y}, width: ${z.width}, depth: ${z.depth}, biome: '${esc(z.biome)}', visited: ${visited}, isExit: ${z.isExit}})`
    );
  }

  // Connections
  for (const c of connections) {
    const cProps: string[] = [`type: '${c.type}'`, `locked: ${c.locked}`];
    if (c.lockType) cProps.push(`lockType: '${esc(c.lockType)}'`);
    if (c.trait) cProps.push(`trait: '${esc(c.trait)}'`);
    lines.push(
      `CREATE (${c.from})-[:CONNECTS_TO {${cProps.join(", ")}}]->(${c.to})`
    );
  }

  // Heroes
  for (const h of heroes) {
    const traitProp = h.trait ? `, trait: '${esc(h.trait)}'` : "";
    lines.push(
      `CREATE (${h.id}:Hero {id: '${esc(h.id)}', name: '${esc(h.name)}', role: '${esc(h.role)}'${traitProp}, glb: '${esc(h.glb)}', hp: ${h.hp}, maxHp: ${h.maxHp}})`
    );
    lines.push(`CREATE (${h.id})-[:IN_ZONE {slot: '${h.slot}'}]->(${h.zoneId})`);
  }

  // Entities (Items & Props)
  for (const e of entities) {
    const unlocksProp = e.unlocks ? `, unlocks: '${esc(e.unlocks)}'` : "";
    lines.push(
      `CREATE (${e.id}:Entity {id: '${esc(e.id)}', name: '${esc(e.name)}', kind: '${e.kind}'${unlocksProp}, glb: '${esc(e.glb)}', state: '${esc(e.state)}'})`
    );
    if (e.carriedBy) {
      lines.push(`CREATE (${e.carriedBy})-[:CARRIES]->(${e.id})`);
    } else if (e.zoneId) {
      lines.push(`CREATE (${e.id})-[:IN_ZONE {slot: '${e.slot}'}]->(${e.zoneId})`);
    }
  }

  // Wants
  for (const w of wants) {
    lines.push(`CREATE (${w.heroId})-[:WANTS]->(${w.itemId})`);
  }

  const cypher = lines.join("\n") + ";\n";

  // Build Manifest Entry
  const formattedId = `floor-zoo-${String(lvlId).padStart(2, "0")}`;
  const manifestEntry = {
    id: formattedId,
    title: `Floor ${lvlId}: ${lvlTitle}`,
    roomCount: placedZones.length,
    cypherUrl: `/dungeons/${formattedId}.cypher`,
    party: heroes.map((h) => ({
      id: h.id,
      name: h.name,
      role: h.role,
      glb: h.glb,
      hp: h.hp,
      maxHp: h.maxHp,
    })),
  };

  return {
    levelId: lvlId,
    title: lvlTitle,
    cypher,
    manifestEntry,
    validation,
    zones: placedZones,
    heroes,
    entities,
  };
}

export function registerInManifest(manifestPath: string, entry: Record<string, unknown>): void {
  const fullPath = resolve(process.cwd(), manifestPath);
  let manifest: Array<Record<string, unknown>> = [];
  try {
    manifest = JSON.parse(readFileSync(fullPath, "utf-8"));
  } catch {
    manifest = [];
  }

  const existingIdx = manifest.findIndex((m) => m.id === entry.id);
  if (existingIdx !== -1) {
    manifest[existingIdx] = entry;
  } else {
    manifest.push(entry);
  }

  writeFileSync(fullPath, JSON.stringify(manifest, null, 2) + "\n", "utf-8");
}
