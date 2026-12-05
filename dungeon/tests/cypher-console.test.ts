import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { DungeonRepository } from "../src/db/queries";
import { RelateWasmDriver } from "../src/db/relate-driver";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { CypherConsole } from "../src/ui/cypher-console";

beforeAll(() => {
  if (!customElements.get("cypher-console")) {
    customElements.define("cypher-console", CypherConsole);
  }
});

describe("<cypher-console> Slide-Out Drawer & Graph AST Execution", () => {
  test("toggles open attribute on 🎮 click and executes :help, :Macro, and hot-reloaded macros", async () => {
    const layout = generateDungeon("console-test-seed", 4);
    const driver = await RelateWasmDriver.create(dungeonToCypher(layout));
    // Load core kernel for tests
    const { kernelToCypher } = await import("../src/gen/kernel");
    driver.runScript(kernelToCypher("core"));
    const bus = new DungeonBus();
    const repo = new DungeonRepository(driver, bus, "h0");

    const consoleEl = new CypherConsole();
    consoleEl.init(repo, driver, bus);
    document.body.appendChild(consoleEl);

    // 1. Starts collapsed; clicking 🎮 toggles [open]
    expect(consoleEl.hasAttribute("open")).toBe(false);
    expect(consoleEl.querySelector(".console-drawer")).not.toBeNull();

    const toggleBtn = consoleEl.querySelector<HTMLButtonElement>(".console-toggle")!;
    toggleBtn.click();
    expect(consoleEl.hasAttribute("open")).toBe(true);

    const input = consoleEl.querySelector<HTMLInputElement>("input")!;
    const form = consoleEl.querySelector<HTMLFormElement>("form")!;
    const logEl = consoleEl.querySelector<HTMLDivElement>(".console-log")!;

    const submitLine = async (cmd: string) => {
      input.value = cmd;
      form.dispatchEvent(new Event("submit", { cancelable: true }));
      await Bun.sleep(15);
    };

    // 2. ':help' queries :Macro nodes from RelateDB and prints usage descriptions
    await submitLine(":help");
    expect(logEl.textContent).toContain(":move <targetId>");
    expect(logEl.textContent).toContain(":trade <targetId> <recipientId>");

    // 3. ':take k0' resolves the :take AST and picks up Rusty Key for h0
    await submitLine(":take k0");
    const inv = await repo.getInventory("h0");
    expect(inv.map((i) => i.id)).toContain("k0");

    // 4. Hot-define a brand-new ':heal' macro via raw Cypher and invoke it immediately
    await submitLine(
      `CREATE (:Macro {verb: ':heal', usage: ':heal', description: 'Restore full HP', mode: 'CYPHER', cypher: 'MATCH (h:Hero {id: $heroId}) SET h.hp = 99 RETURN h.hp AS hp'});`
    );
    await submitLine(":heal");
    expect(logEl.textContent).toContain("99");
  });
});
