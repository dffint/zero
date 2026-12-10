import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { DungeonBus } from "../src/bus";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { DungeonRepository, type GraphDriver } from "../src/db/queries";
import { LevelSelect, matchLevelFromRoster, type LevelManifestEntry } from "../src/ui/level-select";
import { AgentBridge } from "../src/net/agent-bridge";
import { buildCampaignManifest, CAMPAIGN_LEVELS } from "../scripts/build-dungeons";

beforeAll(() => {
  if (!customElements.get("level-select")) {
    customElements.define("level-select", LevelSelect);
  }
});

describe("Multi-Level Dropdown & Per-Level Party Composition", () => {
  test("generateDungeon accepts custom party templates per level", () => {
    const floor2 = generateDungeon("floor-02", 8, [
      { id: "h_cleric", name: "Bram", role: "cleric", glb: "skeleton.glb", hp: 18, maxHp: 18 },
      { id: "h_ranger", name: "Sera", role: "ranger", glb: "skeleton.glb", hp: 16, maxHp: 16 },
      { id: "h_mage", name: "Vael", role: "mage", glb: "skeleton.glb", hp: 12, maxHp: 12 },
    ]);

    expect(floor2.heroes).toHaveLength(3);
    expect(floor2.activeHeroId).toBe("h_cleric");

    const cypher = dungeonToCypher(floor2);
    expect(cypher).toContain(`CREATE (h_cleric:Hero {id: 'h_cleric', name: 'Bram'`);
    expect(cypher).toContain(`CREATE (h_mage:Hero {id: 'h_mage', name: 'Vael'`);
  });

  test("repo.setDriver swaps database cleanly and emits level-loaded", () => {
    const bus = new DungeonBus();
    const driverA: GraphDriver = { query: async () => [] };
    const driverB: GraphDriver = { query: async () => [] };

    const repo = new DungeonRepository(driverA, bus, "h0");
    let lastReason = "";
    bus.addEventListener("state-changed", (ev) => {
      lastReason = (ev as CustomEvent<{ reason: string }>).detail.reason;
    });

    repo.setDriver(driverB, "h_cleric");
    expect(repo.getActiveHeroId()).toBe("h_cleric");
    expect(lastReason).toBe("level-loaded");
  });

  test("<level-select> renders dropdown options and triggers selection callback", async () => {
    const entries: LevelManifestEntry[] = [
      { id: "floor-01", title: "Floor 1: Sunken Crypt", roomCount: 6 },
      { id: "floor-02", title: "Floor 2: Overgrown Ruins", roomCount: 9 },
    ];

    let chosen: LevelManifestEntry | null = null;
    const selector = new LevelSelect();
    await selector.init((lvl) => {
      chosen = lvl;
    }, entries);
    document.body.appendChild(selector);

    const selectEl = selector.querySelector("select")!;
    expect(selectEl).toBeDefined();
    expect(selectEl.options.length).toBeGreaterThanOrEqual(2);

    // Simulate choosing Floor 2
    selectEl.value = "floor-02";
    selectEl.dispatchEvent(new Event("change"));

    expect(chosen).toEqual(entries[1]!);

    // Restart button triggers onSelect for currently selected level
    chosen = null;
    const restartBtn = selector.querySelector<HTMLButtonElement>("#restart-level-btn");
    expect(restartBtn).toBeDefined();
    restartBtn?.click();
    expect(chosen).toEqual(entries[1]!);
  });

  test("matchLevelFromRoster identifies correct floor from hero composition", () => {
    const manifest: LevelManifestEntry[] = [
      {
        id: "floor-01",
        title: "Floor 1",
        roomCount: 6,
        party: [
          { id: "h0", name: "Aric", role: "fighter", glb: "skeleton.glb", hp: 20, maxHp: 20 },
          { id: "h1", name: "Lyra", role: "rogue", glb: "skeleton.glb", hp: 14, maxHp: 14 },
        ],
      },
      {
        id: "floor-zoo-11",
        title: "Floor 11: Peanuts for a Passport",
        roomCount: 7,
        party: [
          { id: "h0", name: "Milo", role: "climber", glb: "milo.glb", hp: 20, maxHp: 20 },
          { id: "h1", name: "Inky", role: "octopus", glb: "inky.glb", hp: 20, maxHp: 20 },
          { id: "h2", name: "Ellie", role: "elephant", glb: "ellie.glb", hp: 20, maxHp: 20 },
          { id: "h3", name: "Waddles", role: "aquatic", glb: "waddles.glb", hp: 20, maxHp: 20 },
        ],
      },
    ];

    expect(matchLevelFromRoster([{ id: "h0", name: "Milo" }, { id: "h1", name: "Inky" }, { id: "h2", name: "Ellie" }, { id: "h3", name: "Waddles" }], manifest)).toBe("floor-zoo-11");
    expect(matchLevelFromRoster([{ id: "h0", name: "Aric" }, { id: "h1", name: "Lyra" }], manifest)).toBe("floor-01");
    expect(matchLevelFromRoster([{ id: "unknown" }], manifest)).toBeNull();
    expect(matchLevelFromRoster([], manifest)).toBeNull();
  });

  test("AgentBridge tracks levelId across GET_LEVEL and LOAD_LEVEL envelopes", async () => {
    const bus = new DungeonBus();
    const mockDriver: GraphDriver = {
      query: async () => [{ id: "h0", name: "Aric", role: "fighter", glb: "skeleton.glb", hp: 20, maxHp: 20 }],
    };
    const repo = new DungeonRepository(mockDriver, bus, "h0");
    const bridge = new AgentBridge(repo, mockDriver, bus, undefined, "floor-zoo-11");

    expect(bridge.getCurrentLevelId()).toBe("floor-zoo-11");

    const getRes = JSON.parse(await bridge.handleMessage(JSON.stringify({ type: "GET_LEVEL", reqId: "req-1" })));
    expect(getRes).toEqual({ type: "LEVEL_INFO", levelId: "floor-zoo-11", reqId: "req-1" });

    const loadRes = JSON.parse(await bridge.handleMessage(JSON.stringify({ type: "LOAD_LEVEL", levelId: "floor-02", reqId: "req-2" })));
    expect(loadRes.type).toBe("LEVEL_LOADED");
    expect(loadRes.levelId).toBe("floor-02");
    expect(bridge.getCurrentLevelId()).toBe("floor-02");
  });

  test("buildCampaignManifest writes manifest.json and .cypher files for every campaign floor", async () => {
    const outDir = "./tmp-test-manifest";

    try {
      const manifestPath = await buildCampaignManifest(outDir, false);
      expect(existsSync(manifestPath)).toBe(true);

      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8")) as LevelManifestEntry[];
      expect(manifest).toHaveLength(CAMPAIGN_LEVELS.length);

      for (const [idx, expected] of CAMPAIGN_LEVELS.entries()) {
        const entry = manifest[idx]!;
        expect(entry.id).toBe(expected.id);
        expect(entry.title).toBe(expected.title);
        expect(entry.cypherUrl).toBe(`/dungeons/${expected.id}.cypher`);

        const cypherFile = `${outDir}/${expected.id}.cypher`;
        expect(existsSync(cypherFile)).toBe(true);

        const cypherContent = readFileSync(cypherFile, "utf-8");
        expect(cypherContent).toContain(`isExit: true`);
        for (const hero of expected.party) {
          expect(cypherContent).toContain(`CREATE (${hero.id}:Hero`);
        }
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
