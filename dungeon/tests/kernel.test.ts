import { describe, expect, test } from "bun:test";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { kernelToCypher, resolveMacroPayload } from "../src/gen/kernel";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";

describe("Graph-Stored DSL AST Kernel (:Macro & :Arg)", () => {
  test("kernelToCypher creates :Macro and :Arg AST nodes inside RelateDB", async () => {
    const layout = generateDungeon("kernel-ast-seed", 4);
    const fullCypher = dungeonToCypher(layout);
    expect(fullCypher).toContain(`:Macro {verb: ':trade'`);

    const driver = await RelateWasmDriver.create(fullCypher);

    // Query the AST for ':trade' directly from RelateDB
    const rows = await driver.query<Record<string, unknown>>(
      `
      MATCH (m:Macro {verb: $verb})
      OPTIONAL MATCH (m)-[r:HAS_ARG]->(a:Arg)
      RETURN m.mode AS mode,
             m.commandType AS commandType,
             m.cypher AS cypher,
             collect({ pos: r.pos, name: a.name }) AS args
      `,
      { verb: ":trade" }
    );

    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    const mode = Array.isArray(row) ? row[0] : row.mode;
    const commandType = Array.isArray(row) ? row[1] : row.commandType;
    const args = (Array.isArray(row) ? row[3] : row.args) as Array<{ pos: number; name: string }>;

    expect(mode).toBe("COMMAND");
    expect(commandType).toBe("TRADE");
    expect(args.filter((a) => a.name != null)).toHaveLength(2);
  });

  test("resolveMacroPayload binds positional CLI tokens onto the returned AST", () => {
    const tradeAst = {
      mode: "COMMAND" as const,
      commandType: "TRADE",
      cypher: null,
      args: [
        { pos: 1, name: "recipientId" },
        { pos: 0, name: "targetId" },
      ],
    };

    const payload = resolveMacroPayload(tradeAst, ["item_potion", "h0"], "h1");
    expect(payload).toEqual({
      type: "COMMAND",
      command: {
        type: "TRADE",
        label: "trade item_potion h0",
        actorId: "h1",
        targetId: "item_potion",
        payload: { targetId: "item_potion", recipientId: "h0" },
      },
    });
  });
});
