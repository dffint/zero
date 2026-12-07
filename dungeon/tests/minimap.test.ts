import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { DungeonRepository, type MinimapState } from "../src/db/queries";
import { DungeonMinimap } from "../src/ui/minimap";

beforeAll(() => {
  if (!customElements.get("dungeon-minimap")) {
    customElements.define("dungeon-minimap", DungeonMinimap);
  }
});

describe("Phase 5: Optional <dungeon-minimap> Web Component", () => {
  test("cypher script marks only starting zone z0 as visited initially", () => {
    const layout = generateDungeon("minimap-seed", 3);
    const cypher = dungeonToCypher(layout);

    const z0 = layout.zones[0]!;
    expect(cypher).toContain(`CREATE (z0:Zone {id: 'z0', name: 'Entry Chamber', x: 0, y: 0, width: ${z0.width}, depth: ${z0.depth}, biome: '${z0.biome}', visited: true, isExit: false})`);
    expect(cypher).toContain(`z1:Zone {id: 'z1', name: 'Crypt Room 1', x: -1, y: 0, width: 10, depth: 12, biome: 'crypt', visited: false, isExit: false}`);
  });

  test("renders SVG rects for visited zones and highlights the current zone", async () => {
    const mockMinimap: MinimapState = {
      currentId: "z1",
      zones: [
        { id: "z0", x: 0, y: 0 },
        { id: "z1", x: 0, y: -1 },
      ],
      links: [{ x1: 0, y1: 0, x2: 0, y2: -1, locked: false }],
    };

    const mockRepo = {
      getMinimapState: async () => mockMinimap,
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const minimap = new DungeonMinimap();
    minimap.init(mockRepo, bus);
    document.body.appendChild(minimap);

    await minimap.refresh();

    const rects = Array.from(minimap.querySelectorAll("rect"));
    const lines = Array.from(minimap.querySelectorAll("line"));

    expect(rects).toHaveLength(2);
    expect(lines).toHaveLength(1);

    const z0Rect = rects.find((r) => r.dataset.zoneId === "z0")!;
    const z1Rect = rects.find((r) => r.dataset.zoneId === "z1")!;

    expect(z0Rect.getAttribute("fill")).toBe("#334155"); // Visited
    expect(z1Rect.getAttribute("fill")).toBe("#f59e0b"); // Current
  });
});
