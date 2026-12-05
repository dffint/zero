// src/gen/kernel.ts

export interface MacroArgAst {
  pos: number;
  name: string;
}

export interface MacroAst {
  mode: "OBSERVE" | "COMMAND" | "CYPHER" | "LOAD_LEVEL";
  commandType?: string | null;
  cypher?: string | null;
  args: MacroArgAst[];
}

interface MacroDef {
  id: string;
  verb: string;
  usage: string;
  description: string;
  mode: MacroAst["mode"];
  commandType?: string;
  cypher?: string;
  args?: Array<{ name: string; kind: string }>;
}

const KERNEL_MACROS: MacroDef[] = [
  {
    id: "m_obs",
    verb: ":obs",
    usage: ":obs",
    description: "Inspect active hero's room, inventory & valid commands",
    mode: "OBSERVE",
  },
  {
    id: "m_move",
    verb: ":move",
    usage: ":move <targetId>",
    description: "Move active hero to an adjacent zone",
    mode: "COMMAND",
    commandType: "MOVE",
    args: [{ name: "targetId", kind: "zone" }],
  },
  {
    id: "m_take",
    verb: ":take",
    usage: ":take <targetId>",
    description: "Pick up an item in the current room",
    mode: "COMMAND",
    commandType: "TAKE",
    args: [{ name: "targetId", kind: "item" }],
  },
  {
    id: "m_drop",
    verb: ":drop",
    usage: ":drop <targetId>",
    description: "Drop a carried item onto the current floor",
    mode: "COMMAND",
    commandType: "DROP",
    args: [{ name: "targetId", kind: "item" }],
  },
  {
    id: "m_trade",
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
    verb: ":unlock",
    usage: ":unlock <targetId>",
    description: "Unlock a door to target zone using a carried key",
    mode: "COMMAND",
    commandType: "UNLOCK",
    args: [{ name: "targetId", kind: "zone" }],
  },
  {
    id: "m_load",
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
    verb: ":roster",
    usage: ":roster",
    description: "List all heroes, HP, and current room locations",
    mode: "CYPHER",
    cypher:
      "MATCH (h:Hero)-[:IN_ZONE]->(z:Zone) RETURN h.id AS id, h.name AS name, z.id AS zone, z.name AS room ORDER BY h.id",
  },
  {
    id: "m_unlock_all",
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

export function kernelToCypher(): string {
  const lines: string[] = ["// Graph DSL Kernel (:Macro & :Arg AST)"];

  for (const m of KERNEL_MACROS) {
    const props = [
      `verb: '${esc(m.verb)}'`,
      `usage: '${esc(m.usage)}'`,
      `description: '${esc(m.description)}'`,
      `mode: '${m.mode}'`,
    ];
    if (m.commandType) props.push(`commandType: '${esc(m.commandType)}'`);
    if (m.cypher) props.push(`cypher: '${esc(m.cypher)}'`);

    lines.push(`CREATE (${m.id}:Macro {${props.join(", ")}})`);

    (m.args ?? []).forEach((arg, pos) => {
      const argVar = `${m.id}_arg_${pos}`;
      lines.push(`CREATE (${argVar}:Arg {pos: ${pos}, name: '${esc(arg.name)}', kind: '${esc(arg.kind)}'})`);
      lines.push(`CREATE (${m.id})-[:HAS_ARG {pos: ${pos}}]->(${argVar})`);
    });
  }

  return lines.join("\n") + ";\n";
}

/** Binds positional CLI tokens onto a queried :Macro AST node to produce a WS envelope */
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

    case "CYPHER":
    default:
      return {
        type: "CYPHER",
        cypher: ast.cypher ?? "",
        params: { heroId: activeHero, ...bound },
      };
  }
}
