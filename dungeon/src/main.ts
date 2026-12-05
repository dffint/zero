import { DungeonBus } from "./bus";
import { DungeonRepository } from "./db/queries";
import { RelateWasmDriver } from "./db/relate-driver";
import { generateDungeon } from "./gen/layout";
import { dungeonToCypher } from "./gen/to-cypher";
import { DungeonViewport } from "./render/viewport";
import { ActionPalette } from "./ui/action-palette";
import { DungeonMinimap } from "./ui/minimap";
import { InventoryDrawer } from "./ui/inventory-drawer";
import { TeamRoster } from "./ui/team-roster";
import { VictoryOverlay } from "./ui/victory-overlay";

// 1. Register Web Components
customElements.define("dungeon-viewport", DungeonViewport);
customElements.define("action-palette", ActionPalette);
customElements.define("dungeon-minimap", DungeonMinimap);
customElements.define("inventory-drawer", InventoryDrawer);
customElements.define("team-roster", TeamRoster);
customElements.define("victory-overlay", VictoryOverlay);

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

async function bootstrap() {
  const cypherScript = await loadBootstrapCypher("seed-01");
  const driver = await RelateWasmDriver.create(cypherScript);

  const bus = new DungeonBus();
  const repo = new DungeonRepository(driver, bus);

  // Sync activeHeroId to the first real :Hero node in the database before rendering
  const roster = await repo.getTeamRoster();
  if (roster.length > 0 && !roster.some((h) => h.id === repo.getActiveHeroId())) {
    repo.setActiveHero(roster[0]!.id);
  }

  const viewport = document.querySelector<DungeonViewport>("dungeon-viewport");
  const palette = document.querySelector<ActionPalette>("action-palette");
  const minimap = document.querySelector<DungeonMinimap>("dungeon-minimap");
  const drawer = document.querySelector<InventoryDrawer>("inventory-drawer");
  const rosterEl = document.querySelector<TeamRoster>("team-roster");
  const victory = document.querySelector<VictoryOverlay>("victory-overlay");

  if (!viewport || !palette) {
    throw new Error("Missing <dungeon-viewport> or <action-palette> in index.html");
  }

  viewport.init(repo, bus);
  palette.init(repo, bus);
  if (minimap) {
    minimap.init(repo, bus);
  }
  if (drawer) {
    drawer.init(repo, bus);
  }
  if (rosterEl) {
    rosterEl.init(repo, bus);
  }
  if (victory) {
    victory.init(repo, bus, () => {
      void bootstrap(`seed-${Math.floor(Math.random()*1000)}`, 1);
    });
  }

  // Trigger initial render for both 3D viewport and action buttons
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
