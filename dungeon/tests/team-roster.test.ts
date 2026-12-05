import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { TeamRoster } from "../src/ui/team-roster";
import type { DungeonRepository } from "../src/db/queries";

beforeAll(() => {
  if (!customElements.get("team-roster")) {
    customElements.define("team-roster", TeamRoster);
  }
});

describe("Team Roster & Multi-Hero Perspective", () => {
  test("renders roster buttons and highlights active hero", async () => {
    const mockRepo = {
      getTeamRoster: async () => [
        { id: "h0", name: "Inky (Octopus)", zoneName: "Entry Chamber", hp: 20, maxHp: 20, isActive: true },
        { id: "h1", name: "Ellie (Elephant)", zoneName: "Crypt Room 3", hp: 14, maxHp: 14, isActive: false },
      ],
      setActiveHero: async () => {},
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const roster = new TeamRoster();
    roster.init(mockRepo, bus);
    document.body.appendChild(roster);

    await roster.refresh();

    const buttons = Array.from(roster.querySelectorAll("button"));
    expect(buttons.length).toBe(2);
    expect(buttons[0]?.textContent).toContain("Inky (Octopus)");
    expect(buttons[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(buttons[1]?.getAttribute("aria-pressed")).toBeNull();
  });

  test("clicking non-active hero calls setActiveHero", async () => {
    let switchedId: string | null = null;
    const mockRepo = {
      getTeamRoster: async () => [
        { id: "h0", name: "Aric", zoneName: "Entry", hp: 20, maxHp: 20, isActive: true },
        { id: "h1", name: "Lyra", zoneName: "Room 2", hp: 14, maxHp: 14, isActive: false },
      ],
      setActiveHero: async (id: string) => { switchedId = id; },
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const roster = new TeamRoster();
    roster.init(mockRepo, bus);
    document.body.appendChild(roster);
    await roster.refresh();

    const buttons = Array.from(roster.querySelectorAll("button"));
    const lyraBtn = buttons[1]!;
    lyraBtn.click();
    await Bun.sleep(0);

    expect(switchedId).toBe("h1");
  });

  test("<team-roster> updates on state-changed", async () => {
    let callCount = 0;
    const mockRepo = {
      getTeamRoster: async () => {
        callCount++;
        return [{ id: "h0", name: "Aric", zoneName: "Entry", hp: 20, maxHp: 20, isActive: true }];
      },
      setActiveHero: async () => {},
    } as unknown as DungeonRepository;

    const bus = new DungeonBus();
    const roster = new TeamRoster();
    roster.init(mockRepo, bus);
    document.body.appendChild(roster);
    await roster.refresh();
    expect(callCount).toBe(1);

    bus.emitStateChanged("hero-switched");
    await Bun.sleep(0);
    expect(callCount).toBe(2);
  });
});
