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

import coreCypher from "./kernels/core.cypher" with { type: "text" };
import dmCypher from "./kernels/dm.cypher" with { type: "text" };

export function kernelToCypher(pack?: string): string {
  if (!pack) return coreCypher + "\n" + dmCypher;
  if (pack === "core") return coreCypher;
  if (pack === "dm") return dmCypher;
  return "";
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
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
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

  return lines.join("\n");
}
