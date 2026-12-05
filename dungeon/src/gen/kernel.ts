// src/gen/kernel.ts
import type { GraphDriver } from "../db/queries";

export interface MacroArgAst {
  pos: number;
  name: string;
}

export interface MacroAst {
  mode: "OBSERVE" | "COMMAND" | "CYPHER" | "LOAD_LEVEL" | "SYSTEM";
  commandType?: string | null;
  systemAction?: string | null;
  cypher?: string | null;
  args: MacroArgAst[];
}

interface MacroDef {
  id: string;
  pack: "core" | "dm";
  verb: string;
  usage: string;
  description: string;
  mode: MacroAst["mode"];
  commandType?: string;
  systemAction?: string;
  cypher?: string;
  args?: Array<{ name: string; kind: string }>;
}

const PACK_META: Record<string, string> = {
  core: "Standard hero movement, inventory & kernel management commands",
  dm: "Dungeon Master & autonomous swarm orchestration commands",
};

const KERNEL_MACROS: MacroDef[] = [
  // --- CORE PACK ---
  {
    id: "m_obs",
    pack: "core",
    verb: ":obs",
    usage: ":obs",
    description: "Inspect active hero's room, inventory & valid commands",
    mode: "OBSERVE",
  },
  {
    id: "m_move",
    pack: "core",
    verb: ":move",
    usage: ":move <targetId>",
    description: "Move active hero to an adjacent zone",
    mode: "COMMAND",
    commandType: "MOVE",
    args: [{ name: "targetId", kind: "zone" }],
  },
  {
    id: "m_take",
    pack: "core",
    verb: ":take",
    usage: ":take <targetId>",
    description: "Pick up an item in the current room",
    mode: "COMMAND",
    commandType: "TAKE",
    args: [{ name: "targetId", kind: "item" }],
  },
  {
    id: "m_drop",
    pack: "core",
    verb: ":drop",
    usage: ":drop <targetId>",
    description: "Drop a carried item onto the current floor",
    mode: "COMMAND",
    commandType: "DROP",
    args: [{ name: "targetId", kind: "item" }],
  },
  {
    id: "m_trade",
    pack: "core",
    verb: ":trade",
    usage: ":trade <targetId> <recipientId>",
    description: "Give a carried item to a co-located teammate",
    mode: "COMMAND",
    commandType: "TRADE",
    args: [
      { name: "targetId", kind: "item" },
      { name: "recipientId", kind: "hero" },
    ],
  },
  {
    id: "m_unlock",
    pack: "core",
    verb: ":unlock",
    usage: ":unlock <targetId>",
    description: "Unlock a door to target zone using a carried key",
    mode: "COMMAND",
    commandType: "UNLOCK",
    args: [{ name: "targetId", kind: "zone" }],
  },
  {
    id: "m_load",
    pack: "core",
    verb: ":load",
    usage: ":load <seed> [rooms]",
    description: "Generate and load a fresh procedural dungeon floor",
    mode: "LOAD_LEVEL",
    args: [
      { name: "seed", kind: "string" },
      { name: "rooms", kind: "number" },
    ],
  },
  {
    id: "m_roster",
    pack: "core",
    verb: ":roster",
    usage: ":roster",
    description: "List all heroes, HP, and current room locations",
    mode: "CYPHER",
    cypher:
      "MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id",
  },
  {
    id: "m_ls_kernels",
    pack: "core",
    verb: ":ls_kernels",
    usage: ":ls_kernels",
    description: "List loaded :KernelPack groups and available packs (core, dm)",
    mode: "SYSTEM",
    systemAction: "LS_KERNELS",
  },
  {
    id: "m_load_kernel",
    pack: "core",
    verb: ":load_kernel",
    usage: ":load_kernel <pack>",
    description: "Hot-load a macro pack into the live graph (e.g. :load_kernel dm)",
    mode: "SYSTEM",
    systemAction: "LOAD_KERNEL",
    args: [{ name: "pack", kind: "string" }],
  },
  {
    id: "m_save_kernel",
    pack: "core",
    verb: ":save_kernel",
    usage: ":save_kernel [packName]",
    description: "Serialize active :Macro AST nodes into a reusable .cypher script",
    mode: "SYSTEM",
    systemAction: "SAVE_KERNEL",
    args: [{ name: "packName", kind: "string" }],
  },

  // --- DM / SWARM PACK ---
  {
    id: "m_solve",
    pack: "dm",
    verb: ":solve",
    usage: ":solve",
    description: "Run autonomous co-op swarm solver on the current floor",
    mode: "SYSTEM",
    systemAction: "SOLVE_SWARM",
  },
  {
    id: "m_unlock_all",
    pack: "dm",
    verb: ":unlock_all",
    usage: ":unlock_all",
    description: "[DM] Unlock every door in the current dungeon",
    mode: "CYPHER",
    cypher:
      "MATCH ()-[c:CONNECTS_TO]->() SET c.locked = false RETURN count(c) AS unlocked",
  },
];

function esc(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function getAvailablePackNames(): string[] {
  return Object.keys(PACK_META);
}

export function kernelToCypher(packFilter?: string): string {
  const selected = packFilter
    ? KERNEL_MACROS.filter((m) => m.pack === packFilter)
    : KERNEL_MACROS;

  if (selected.length === 0) {
    throw new Error(`Unknown kernel pack '${packFilter}'. Available: ${getAvailablePackNames().join(", ")}`);
  }

  const lines: string[] = ["// Graph DSL Kernel (:KernelPack -> :Macro -> :Arg AST)"];
  const createdPacks = new Set<string>();

  for (const m of selected) {
    const packVar = `pack_${m.pack}`;
    if (!createdPacks.has(m.pack)) {
      createdPacks.add(m.pack);
      const desc = PACK_META[m.pack] ?? "Custom macro pack";
      lines.push(
        `CREATE (${packVar}:KernelPack {name: '${esc(m.pack)}', description: '${esc(desc)}'})`
      );
    }

    const props = [
      `verb: '${esc(m.verb)}'`,
      `usage: '${esc(m.usage)}'`,
      `description: '${esc(m.description)}'`,
      `mode: '${m.mode}'`,
    ];
    if (m.commandType) props.push(`commandType: '${esc(m.commandType)}'`);
    if (m.systemAction) props.push(`systemAction: '${esc(m.systemAction)}'`);
    if (m.cypher) props.push(`cypher: '${esc(m.cypher)}'`);

    lines.push(`CREATE (${m.id}:Macro {${props.join(", ")}})`);
    lines.push(`CREATE (${packVar})-[:CONTAINS]->(${m.id})`);

    (m.args ?? []).forEach((arg, pos) => {
      const argVar = `${m.id}_arg_${pos}`;
      lines.push(
        `CREATE (${argVar}:Arg {pos: ${pos}, name: '${esc(arg.name)}', kind: '${esc(arg.kind)}'})`
      );
      lines.push(`CREATE (${m.id})-[:HAS_ARG {pos: ${pos}}]->(${argVar})`);
    });
  }

  return lines.join("\n") + ";\n";
}

export function resolveMacroPayload(
  ast: MacroAst,
  tokens: string[],
  activeHero: string
): Record<string, unknown> {
  const sortedArgs = [...(ast.args ?? [])]
    .filter((a) => a && a.name != null)
    .sort((a, b) => Number(a.pos) - Number(b.pos));

  const bound: Record<string, unknown> = {};
  sortedArgs.forEach((arg, i) => {
    if (tokens[i] !== undefined) {
      bound[arg.name] = tokens[i];
    }
  });

  switch (ast.mode) {
    case "OBSERVE":
      return { type: "OBSERVE", heroId: activeHero };

    case "COMMAND":
      return {
        type: "COMMAND",
        command: {
          type: ast.commandType,
          label: `${ast.commandType?.toLowerCase()} ${tokens.join(" ")}`.trim(),
          actorId: activeHero,
          targetId: String(bound.targetId ?? ""),
          payload: bound,
        },
      };

    case "LOAD_LEVEL":
      return {
        type: "LOAD_LEVEL",
        seed: String(bound.seed ?? `seed-${Date.now()}`),
        rooms: bound.rooms ? Number(bound.rooms) : 8,
      };

    case "SYSTEM":
      return {
        type: "SYSTEM",
        systemAction: ast.systemAction,
        params: bound,
      };

    case "CYPHER":
    default:
      return {
        type: "CYPHER",
        cypher: ast.cypher ?? "",
        params: { heroId: activeHero, ...bound },
      };
  }
}

export async function exportKernelFromDriver(
  driver: GraphDriver,
  packName = "custom"
): Promise<string> {
  const rows = await driver.query<Record<string, unknown>>(`
    MATCH (m:Macro)
    OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg)
    RETURN m.verb AS verb, m.usage AS usage, m.description AS description,
           m.mode AS mode, m.commandType AS commandType, m.systemAction AS systemAction,
           m.cypher AS cypher,
           collect({ pos: r.pos, name: a.name, kind: a.kind }) AS args
    ORDER BY m.verb
  `);

  const safePack = packName.replace(/[^a-zA-Z0-9_]/g, "_");
  const lines = [
    `// Exported Graph DSL Kernel Pack: ${esc(packName)}`,
    `CREATE (pack_${safePack}:KernelPack {name: '${esc(packName)}', description: 'Exported custom macro pack'})`,
  ];

  rows.forEach((row, idx) => {
    const m = Array.isArray(row)
      ? {
          verb: row[0],
          usage: row[1],
          description: row[2],
          mode: row[3],
          commandType: row[4],
          systemAction: row[5],
          cypher: row[6],
          args: row[7],
        }
      : row;

    const mVar = `m_${idx}`;
    const props = [
      `verb: '${esc(String(m.verb))}'`,
      `usage: '${esc(String(m.usage))}'`,
      `description: '${esc(String(m.description))}'`,
      `mode: '${esc(String(m.mode))}'`,
    ];
    if (m.commandType) props.push(`commandType: '${esc(String(m.commandType))}'`);
    if (m.systemAction) props.push(`systemAction: '${esc(String(m.systemAction))}'`);
    if (m.cypher) props.push(`cypher: '${esc(String(m.cypher))}'`);

    lines.push(`CREATE (${mVar}:Macro {${props.join(", ")}})`);
    lines.push(`CREATE (pack_${safePack})-[:CONTAINS]->(${mVar})`);

    const args = ((m.args as Array<{ pos: number; name: string; kind: string }>) ?? [])
      .filter((a) => a && a.name != null)
      .sort((a, b) => Number(a.pos) - Number(b.pos));

    args.forEach((a, aIdx) => {
      const aVar = `${mVar}_arg_${aIdx}`;
      lines.push(
        `CREATE (${aVar}:Arg {pos: ${a.pos}, name: '${esc(a.name)}', kind: '${esc(a.kind ?? "string")}'})`
      );
      lines.push(`CREATE (${mVar})-[:HAS_ARG {pos: ${a.pos}}]->(${aVar})`);
    });
  });

  return lines.join("\n") + ";\n";
}
