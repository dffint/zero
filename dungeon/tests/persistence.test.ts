// tests/persistence.test.ts
import { describe, expect, test, afterAll } from "bun:test";
import { rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { savePackToDisk } from "../src/kernel/persistence";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { kernelToCypher, KernelService } from "../src/kernel";

describe("Persistence Adapter & Save Kernel Workflow", () => {
  const testPacksDir = "./scratch/test-packs";
  const testOutDir = "./scratch/test-out";

  afterAll(() => {
    rmSync(testPacksDir, { recursive: true, force: true });
    rmSync(testOutDir, { recursive: true, force: true });
  });

  test("savePackToDisk writes cypher to target directory", async () => {
    const dummyCypher = `MERGE (m:Macro {verb: ':ping', usage: ':ping', description: 'pong'});`;
    const res = await savePackToDisk("testpack", dummyCypher, {
      packsDir: testPacksDir,
      outDir: testOutDir,
      compileRl: false,
    });

    expect(res.filePath).toBe(join(testPacksDir, "testpack.cypher"));
    expect(existsSync(res.filePath)).toBe(true);
    expect(readFileSync(res.filePath, "utf-8")).toBe(dummyCypher);
  });

  test("KernelService :save_kernel exports live AST with MERGE idempotency", async () => {
    const driver = await RelateWasmDriver.create(
      `${kernelToCypher()}\nMERGE (m:Macro {verb: ':test_persist', usage: ':test_persist', description: 'Test', mode: 'CYPHER', cypher: 'RETURN 1'})`
    );
    const service = new KernelService(driver);

    const result = await service.execute(":save_kernel custom", {
      driver,
      actorId: "h0",
    });

    expect(result.ok).toBe(true);
    expect(result.type).toBe("KERNEL_EXPORTED");
    expect(result.data?.cypher).toContain(":Macro {verb: ':test_persist'}");
  });
});
