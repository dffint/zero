import { DungeonBus } from "./bus";
import { DungeonRepository } from "./db/queries";
import { RelateWasmDriver } from "./db/relate-driver";
import { generateDungeon } from "./gen/layout";
import { dungeonToCypher } from "./gen/to-cypher";
import { DungeonViewport } from "./render/viewport";
import { ActionPalette } from "./ui/action-palette";
import { DungeonMinimap } from "./ui/minimap";

// 1. Register Web Components
customElements.define("dungeon-viewport", DungeonViewport);
customElements.define("action-palette", ActionPalette);
customElements.define("dungeon-minimap", DungeonMinimap);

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

  const viewport = document.querySelector<DungeonViewport>("dungeon-viewport");
  const palette = document.querySelector<ActionPalette>("action-palette");
  const minimap = document.querySelector<DungeonMinimap>("dungeon-minimap");

  if (!viewport || !palette) {
    throw new Error("Missing <dungeon-viewport> or <action-palette> in index.html");
  }

  viewport.init(repo, bus);
  palette.init(repo, bus);
  if (minimap) {
    minimap.init(repo, bus);
  }

  // Trigger initial render for both 3D viewport and action buttons
  await Promise.all([
    viewport.renderCurrentRoom(),
    palette.refresh(),
    minimap?.refresh(),
  ]);
}

bootstrap().catch(console.error);
