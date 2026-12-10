import { DungeonBus } from "./bus";
import { DungeonRepository, type GraphDriver } from "./db/queries";
import { RelateWasmDriver } from "./db/relate-driver";
import { WsGraphDriver } from "./db/ws-driver";
import { kernelToCypher } from "./gen/kernel";
import { generateDungeon } from "./gen/layout";
import { dungeonToCypher } from "./gen/to-cypher";
import { DungeonViewport } from "./render/viewport";
import { ActionPalette } from "./ui/action-palette";
import { CypherConsole } from "./ui/cypher-console";
import { InventoryDrawer } from "./ui/inventory-drawer";
import { LevelSelect, matchLevelFromRoster, type LevelManifestEntry } from "./ui/level-select";
import { DungeonMinimap } from "./ui/minimap";
import { TeamRoster } from "./ui/team-roster";
import { VictoryOverlay } from "./ui/victory-overlay";
import { DungeonCompass } from "./ui/compass";

customElements.define("dungeon-viewport", DungeonViewport);
customElements.define("action-palette", ActionPalette);
customElements.define("dungeon-minimap", DungeonMinimap);
customElements.define("inventory-drawer", InventoryDrawer);
customElements.define("team-roster", TeamRoster);
customElements.define("victory-overlay", VictoryOverlay);
customElements.define("level-select", LevelSelect);
customElements.define("cypher-console", CypherConsole);
customElements.define("dungeon-compass", DungeonCompass);

async function bootstrap() {
  const bus = new DungeonBus();

  const cfg = await fetch("/api/config")
    .then((r) => r.json())
    .catch(() => ({ wsEnabled: false }));

  let wsDriver: WsGraphDriver | null = null;
  let activeDriver: GraphDriver;

  if (cfg.wsEnabled) {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    wsDriver = await WsGraphDriver.connect(`${proto}//${location.host}/ws`, bus);
    activeDriver = wsDriver;
  } else {
    const initialCypher = `${dungeonToCypher(generateDungeon("floor-01", 6))}\n${kernelToCypher()}`;
    activeDriver = await RelateWasmDriver.create(initialCypher);
  }

  const repo = new DungeonRepository(activeDriver, bus);

  const viewport = document.querySelector<DungeonViewport>("dungeon-viewport");
  const palette = document.querySelector<ActionPalette>("action-palette");
  const minimap = document.querySelector<DungeonMinimap>("dungeon-minimap");
  const drawer = document.querySelector<InventoryDrawer>("inventory-drawer");
  const teamRoster = document.querySelector<TeamRoster>("team-roster");
  const victory = document.querySelector<VictoryOverlay>("victory-overlay");
  const levelSelect = document.querySelector<LevelSelect>("level-select");
  const cypherConsole = document.querySelector<CypherConsole>("cypher-console");
  const compass = document.querySelector<DungeonCompass>("dungeon-compass");

  let currentLevelId = "floor-01";

  const loadLevel = async (entry: LevelManifestEntry, dropdownValue?: string) => {
    currentLevelId = entry.id;
    let cypherScript: string | null = null;
    if (entry.cypherUrl) {
      try {
        const res = await fetch(entry.cypherUrl);
        if (res.ok) cypherScript = await res.text();
      } catch {}
    }
    if (!cypherScript) {
      cypherScript = dungeonToCypher(generateDungeon(entry.id, entry.roomCount, entry.party));
    }

    if (wsDriver) {
      const res = await wsDriver.sendEnvelope({ type: "LOAD_LEVEL", levelId: entry.id, cypher: cypherScript });
      const nextHeroId = res.roster?.[0]?.id ?? entry.party?.[0]?.id ?? "h0";
      repo.setActiveHero(nextHeroId);
    } else {
      const localDriver = await RelateWasmDriver.create(`${cypherScript}\n${kernelToCypher()}`);
      repo.setDriver(localDriver, entry.party?.[0]?.id ?? "h0");
      cypherConsole?.setDriver(localDriver);
      const roster = await repo.getTeamRoster();
      if (roster.length > 0) {
        repo.setActiveHero(roster[0]!.id);
      }
    }

    levelSelect?.setSelectedId(dropdownValue ?? entry.id);

    if (typeof window !== "undefined" && window.location) {
      const url = new URL(window.location.href);
      if (url.searchParams.get("level") !== entry.id) {
        url.searchParams.set("level", entry.id);
        window.history.replaceState({}, "", url.toString());
      }
    }
  };

  const toastEl = document.getElementById("swarm-toast");
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  bus.addEventListener("state-changed", (ev) => {
    const detail = (ev as CustomEvent<{ reason: string; actorId?: string; summary?: string }>).detail;
    if (detail?.reason === "level-loaded") {
      // Ensure active hero and dropdown match newly loaded floor
      repo.getTeamRoster().then(async (roster) => {
        if (roster.length > 0 && roster[0]!.id !== repo.getActiveHeroId()) {
          repo.setActiveHero(roster[0]!.id, true);
        }
        let levelId: string | null = null;
        if (wsDriver) {
          try {
            const info = await wsDriver.sendEnvelope({ type: "GET_LEVEL" });
            if (info?.levelId) levelId = String(info.levelId);
          } catch {}
        }
        if (!levelId) {
          levelId = matchLevelFromRoster(roster, levelSelect?.getLevels() ?? []);
        }
        if (levelId) {
          currentLevelId = levelId;
          levelSelect?.setSelectedId(levelId);
          if (typeof window !== "undefined" && window.location) {
            const url = new URL(window.location.href);
            if (url.searchParams.get("level") !== levelId) {
              url.searchParams.set("level", levelId);
              window.history.replaceState({}, "", url.toString());
            }
          }
        }
      }).catch(() => {});
    }
    if (detail?.summary && toastEl) {
      toastEl.textContent = `🤖 ${detail.summary}`;
      toastEl.classList.add("visible");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2200);
    }
    if (detail?.reason === "command-executed" && detail.actorId && detail.actorId !== repo.getActiveHeroId()) {
      // Update activeHeroId silently so the existing 'command-executed' refresh renders the new hero once
      repo.setActiveHero(detail.actorId, true);
    }
  });

  viewport?.init(repo, bus);
  palette?.init(repo, bus);
  minimap?.init(repo, bus);
  drawer?.init(repo, bus);
  teamRoster?.init(repo, bus);
  compass?.init(bus, viewport?.getYaw() ?? 0);
  cypherConsole?.init(repo, activeDriver, bus, async (seed, rooms) => {
    await loadLevel({ id: seed, title: seed, roomCount: rooms });
  });

  await levelSelect?.init((chosen) => {
    const dropdownVal = levelSelect.getSelectedId();
    void loadLevel(chosen, dropdownVal);
  });
  victory?.init(repo, bus, () => {
    const levels = levelSelect?.getLevels() ?? [];
    const curIdx = levels.findIndex((l) => l.id === currentLevelId);
    if (curIdx !== -1 && curIdx + 1 < levels.length) {
      void loadLevel(levels[curIdx + 1]!);
    } else {
      const nextSeed = `endless-${Date.now().toString(36)}`;
      void loadLevel(
        { id: nextSeed, title: `Endless (${nextSeed})`, roomCount: 10 },
        "__random__"
      );
    }
  });

  const levels = levelSelect?.getLevels() ?? [];
  const firstLevel = levels[0] ?? { id: "floor-01", title: "Floor 1", roomCount: 6 };

  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const requestedLevelId = urlParams?.get("level");
  const requestedLevel = requestedLevelId ? levels.find((l) => l.id === requestedLevelId) : null;

  if (wsDriver) {
    const existingRoster = await repo.getTeamRoster();
    if (existingRoster.length > 0) {
      let activeLevelId: string | null = null;
      try {
        const info = await wsDriver.sendEnvelope({ type: "GET_LEVEL" });
        if (info?.levelId) activeLevelId = String(info.levelId);
      } catch {}

      if (!activeLevelId) {
        activeLevelId = matchLevelFromRoster(existingRoster, levels);
      }

      // If user explicitly navigated to a different floor via URL, load that floor
      if (requestedLevel && activeLevelId && requestedLevel.id !== activeLevelId) {
        await loadLevel(requestedLevel);
      } else {
        const finalId = activeLevelId ?? requestedLevelId ?? firstLevel.id;
        currentLevelId = finalId;
        levelSelect?.setSelectedId(finalId);
        repo.setActiveHero(existingRoster[0]!.id);

        if (typeof window !== "undefined" && window.location) {
          const url = new URL(window.location.href);
          if (url.searchParams.get("level") !== finalId) {
            url.searchParams.set("level", finalId);
            window.history.replaceState({}, "", url.toString());
          }
        }
      }
    } else {
      await loadLevel(requestedLevel ?? firstLevel);
    }
  } else {
    await loadLevel(requestedLevel ?? firstLevel);
  }

  await Promise.all([
    viewport?.renderCurrentRoom(),
    palette?.refresh(),
    minimap?.refresh(),
    drawer?.refresh(),
    teamRoster?.refresh(),
  ]);
}

bootstrap().catch(console.error);
