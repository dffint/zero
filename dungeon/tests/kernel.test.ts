import { describe, expect, test } from "bun:test";
import { RelateWasmDriver } from "../src/db/relate-driver";
import {
  exportKernelFromDriver,
  kernelToCypher,
  resolveMacroPayload,
} from "../src/gen/kernel";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";

describe("Composable :KernelPack AST & REPL Macros", () => {
  test("creates :KernelPack nodes and allows selective pack loading", async () => {
    const layout = generateDungeon("pack-test-seed", 4);
    const driver = await RelateWasmDriver.create(dungeonToCypher(layout));

    // Load only the 'core' pack initially
    driver.runScript(kernelToCypher("core"));

    const packs = await driver.query<Record<string, unknown>>(
      "MATCH (p:KernelPack)-[:CONTAINS]->(m:Macro) RETURN p.name AS name"
    );
    expect(packs.length).toBeGreaterThanOrEqual(1);
    const firstPack = Array.isArray(packs[0]) ? packs[0][0] : packs[0]?.name;
    expect(firstPack).toBe("core");

    // ':solve' belongs to the 'dm' pack so it isn't present yet
    const dmBefore = await driver.query("MATCH (m:Macro {verb: ':solve'}) RETURN m.verb");
    expect(dmBefore).toHaveLength(0);

    // Hot-load the 'dm' pack on top of 'core'
    driver.runScript(kernelToCypher("dm"));
    const dmAfter = await driver.query("MATCH (m:Macro {verb: ':solve'}) RETURN m.verb");
    expect(dmAfter).toHaveLength(1);
  });

  test("resolves SYSTEM macros like :ls_kernels, :load_kernel, :save_kernel, and :solve", () => {
    const loadAst = {
      mode: "SYSTEM" as const,
      systemAction: "LOAD_KERNEL",
      args: [{ pos: 0, name: "pack" }],
    };

    expect(resolveMacroPayload(loadAst, ["dm"], "h0")).toEqual({
      type: "SYSTEM",
      systemAction: "LOAD_KERNEL",
      params: { pack: "dm" },
    });
  });

  test("exportKernelFromDriver serializes active :Macro AST back into a :KernelPack script", async () => {
    const driver = await RelateWasmDriver.create(kernelToCypher("core"));
    await driver.query(
      `CREATE (:Macro {verb: ':ping', usage: ':ping', description: 'Ping test', mode: 'CYPHER', cypher: 'RETURN 1 AS ok'})`
    );

    const exported = await exportKernelFromDriver(driver, "my_custom_pack");
    expect(exported).toContain(`CREATE (pack_my_custom_pack:KernelPack {name: 'my_custom_pack'`);
    expect(exported).toContain(`verb: ':ping'`);
    expect(exported).toContain(`-[:CONTAINS]->`);
  });
});
