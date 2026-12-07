// src/kernel/serializer.ts
import type { GraphDriver } from "../db/queries";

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
    `MERGE (pack_${safePack}:KernelPack {name: '${esc(packName)}'})\n  ON CREATE SET pack_${safePack}.description = 'Exported custom macro pack';`,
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
    const setProps = [
      `${mVar}.usage = '${esc(String(m.usage))}'`,
      `${mVar}.description = '${esc(String(m.description))}'`,
      `${mVar}.mode = '${esc(String(m.mode))}'`,
    ];
    if (m.commandType) setProps.push(`${mVar}.commandType = '${esc(String(m.commandType))}'`);
    if (m.systemAction) setProps.push(`${mVar}.systemAction = '${esc(String(m.systemAction))}'`);
    if (m.cypher) setProps.push(`${mVar}.cypher = '${esc(String(m.cypher))}'`);

    lines.push(
      `MERGE (${mVar}:Macro {verb: '${esc(String(m.verb))}'})\n  SET ${setProps.join(", ")};`
    );
    lines.push(`MERGE (pack_${safePack})-[:CONTAINS]->(${mVar});`);

    const args = ((m.args as Array<{ pos: number; name: string; kind?: string }>) ?? [])
      .filter((a) => a && a.name != null)
      .sort((a, b) => Number(a.pos) - Number(b.pos));

    args.forEach((a, aIdx) => {
      const aVar = `${mVar}_arg_${aIdx}`;
      lines.push(
        `MERGE (${aVar}:Arg {name: '${esc(a.name)}', kind: '${esc(a.kind ?? "string")}'})\n  ON CREATE SET ${aVar}.pos = ${a.pos};`
      );
      lines.push(`MERGE (${mVar})-[:HAS_ARG {pos: ${a.pos}}]->(${aVar});`);
    });
  });

  return lines.join("\n");
}
