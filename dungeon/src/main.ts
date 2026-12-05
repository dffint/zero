import { DungeonBus } from "./bus";
import { DungeonRepository } from "./db/queries";
import { RelateWasmDriver } from "./db/relate-driver";
import { WsGraphDriver } from "./db/ws-driver";
import { generateDungeon } from "./gen/layout";
import { dungeonToCypher } from "./gen/to-cypher";
import { kernelToCypher } from "./gen/kernel";
import { DungeonViewport } from "./render/viewport";
import { ActionPalette } from "./ui/action-palette";
import { DungeonMinimap } from "./ui/minimap";
import { InventoryDrawer } from "./ui/inventory-drawer";
import { TeamRoster } from "./ui/team-roster";
import { VictoryOverlay } from "./ui/victory-overlay";
import { LevelSelect, type LevelManifestEntry } from "./ui/level-select";
import { CypherConsole } from "./ui/cypher-console";

// 1. Register Web Components
customElements.define("dungeon-viewport", DungeonViewport);
customElements.define("action-palette", ActionPalette);
customElements.define("dungeon-minimap", DungeonMinimap);
customElements.define("inventory-drawer", InventoryDrawer);
customElements.define("team-roster", TeamRoster);
customElements.define("victory-overlay", VictoryOverlay);
customElements.define("level-select", LevelSelect);
customElements.define("cypher-console", CypherConsole);

async function loadBootstrapCypher(seed = "seed-01"): Promise<string> {
  try {
    const res = await fetch(`/dungeons/${seed}.cypher`);
    if (res.ok) return await res.text();
  } catch {
    // Fallback to client-side generation if prebuilt seed isn't present
  }
  const layout = generateDungeon(seed, 8);
  return dungeonToCypher(layout);
}

async function loadLevel(level: LevelManifestEntry, repo: DungeonRepository, levelSelect?: LevelSelect) {
  const seed = level.id;
  const cypherScript = await loadBootstrapCypher(seed);
  const driver = await RelateWasmDriver.create(cypherScript);
  // Load core kernel pack on boot so :help/:move/etc are always available
  driver.runScript(kernelToCypher("core"));
  repo.setDriver(driver, level.party?.[0]?.id ?? "h0");
  const consoleEl = document.querySelector<CypherConsole>("cypher-console");
  consoleEl?.setDriver(driver);
  if (levelSelect) levelSelect.setSelectedId(seed);
}

async function bootstrap() {
  const config = await fetch("/api/config").then(r => r.json()).catch(() => ({ wsEnabled: false }));
  const wsEnabled = config.wsEnabled;

  const bus = new DungeonBus();
  let driver: any;
  if (wsEnabled) {
    driver = await WsGraphDriver.connect(`ws://${location.host}/ws`, bus);
  } else {
    driver = await RelateWasmDriver.create(await loadBootstrapCypher("floor-01"));
    driver.runScript(kernelToCypher("core"));
  }
  const repo = new DungeonRepository(driver, bus);

  const levelSelect = document.querySelector<LevelSelect>("level-select");
  const viewport = document.querySelector<DungeonViewport>("dungeon-viewport");
  const palette = document.querySelector<ActionPalette>("action-palette");
  const minimap = document.querySelector<DungeonMinimap>("dungeon-minimap");
  const drawer = document.querySelector<InventoryDrawer>("inventory-drawer");
  const rosterEl = document.querySelector<TeamRoster>("team-roster");
  const victory = document.querySelector<VictoryOverlay>("victory-overlay");
  const cypherConsole = document.querySelector<CypherConsole>("cypher-console");

  if (!viewport || !palette) {
    throw new Error("Missing <dungeon-viewport> or <action-palette> in index.html");
  }

  viewport.init(repo, bus);
  palette.init(repo, bus);
  if (minimap) minimap.init(repo, bus);
  if (drawer) drawer.init(repo, bus);
  if (rosterEl) rosterEl.init(repo, bus);
  if (victory) {
    victory.init(repo, bus, async () => {
      await loadLevel({ id: `floor-${Math.floor(Math.random()*1000)}`, title: "Next", roomCount: 8 }, repo, levelSelect);
    });
  }
  if (cypherConsole) {
    cypherConsole.init(repo, driver, bus, async (seed, rooms) => {
      // In ws mode, send LOAD_LEVEL via driver
      if (wsEnabled) {
        await (driver as WsGraphDriver).sendEnvelope({ type: "LOAD_LEVEL", seed, rooms });
      } else {
        const layout = generateDungeon(seed, rooms);
        const newDriver = await RelateWasmDriver.create(dungeonToCypher(layout));
        newDriver.runScript(kernelToCypher("core"));
        repo.setDriver(newDriver, repo.getActiveHeroId());
        cypherConsole.setDriver(newDriver);
      }
    });
  }

  await levelSelect?.init(async (chosen) => {
    await loadLevel(chosen, repo, levelSelect);
    await Promise.all([
      viewport.renderCurrentRoom(),
      palette.refresh(),
      minimap?.refresh(),
      drawer?.refresh(),
      rosterEl?.refresh(),
      victory?.refresh(),
    ]);
  });

  const initialLevel: LevelManifestEntry = levelSelect?.getLevels()[0] ?? {
    id: "floor-01",
    title: "Floor 1: Sunken Crypt",
    roomCount: 6,
  };
  await loadLevel(initialLevel, repo, levelSelect);

  // Trigger initial render
  await Promise.all([
    viewport.renderCurrentRoom(),
    palette.refresh(),
    minimap?.refresh(),
    drawer?.refresh(),
    rosterEl?.refresh(),
    victory?.refresh(),
  ]);
}

bootstrap().catch(console.error);
