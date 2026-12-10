import { beforeAll, describe, expect, test } from "bun:test";
import { DungeonBus } from "../src/bus";
import { DungeonCompass, yawToCardinal, yawToDegrees } from "../src/ui/compass";

beforeAll(() => {
  if (!customElements.get("dungeon-compass")) {
    customElements.define("dungeon-compass", DungeonCompass);
  }
});

describe("<dungeon-compass> Navigation & Heading Indicator", () => {
  test("yawToCardinal maps radians to correct cardinal directions", () => {
    expect(yawToCardinal(0)).toBe("North");
    expect(yawToCardinal(-Math.PI / 2)).toBe("East");
    expect(yawToCardinal(Math.PI)).toBe("South");
    expect(yawToCardinal(-Math.PI)).toBe("South");
    expect(yawToCardinal(Math.PI / 2)).toBe("West");
  });

  test("yawToDegrees converts camera yaw to SVG rotation angle", () => {
    expect(yawToDegrees(0)).toBeCloseTo(0);
    expect(yawToDegrees(-Math.PI / 2)).toBeCloseTo(90);
    expect(yawToDegrees(Math.PI)).toBeCloseTo(-180);
    expect(yawToDegrees(Math.PI / 2)).toBeCloseTo(-90);
  });

  test("renders compass dial, cardinal labels, and needle element", () => {
    const bus = new DungeonBus();
    const compass = new DungeonCompass();
    compass.init(bus, 0);
    document.body.appendChild(compass);

    expect(compass.getYaw()).toBe(0);
    expect(compass.getCardinal()).toBe("North");

    const svg = compass.querySelector("svg.compass-svg");
    expect(svg).not.toBeNull();

    const texts = Array.from(compass.querySelectorAll("text")).map((t) => t.textContent);
    expect(texts).toContain("N");
    expect(texts).toContain("E");
    expect(texts).toContain("S");
    expect(texts).toContain("W");

    const needle = compass.querySelector<SVGGElement>(".compass-needle");
    expect(needle).not.toBeNull();
    expect(needle?.style.transform).toBe("rotate(0deg)");

    const headingText = compass.querySelector(".compass-heading-text");
    expect(headingText?.textContent).toBe("North");
  });

  test("updates needle rotation and heading text when camera-heading event fires", () => {
    const bus = new DungeonBus();
    const compass = new DungeonCompass();
    compass.init(bus, 0);
    document.body.appendChild(compass);

    // Turn East
    bus.emitCameraHeading(-Math.PI / 2);
    expect(compass.getYaw()).toBeCloseTo(-Math.PI / 2);
    expect(compass.getCardinal()).toBe("East");
    expect(compass.querySelector(".compass-heading-text")?.textContent).toBe("East");

    const needle = compass.querySelector<SVGGElement>(".compass-needle");
    expect(needle?.style.transform).toBe("rotate(90deg)");

    // Turn South
    bus.emitCameraHeading(Math.PI);
    expect(compass.getCardinal()).toBe("South");
    expect(compass.querySelector(".compass-heading-text")?.textContent).toBe("South");

    // Turn West
    bus.emitCameraHeading(Math.PI / 2);
    expect(compass.getCardinal()).toBe("West");
    expect(compass.querySelector(".compass-heading-text")?.textContent).toBe("West");
  });

  test("clicking turn buttons emits camera-turn event with expected deltaYaw", () => {
    const bus = new DungeonBus();
    const compass = new DungeonCompass();
    compass.init(bus, 0);
    document.body.appendChild(compass);

    let recordedTurn: number | null = null;
    bus.addEventListener("camera-turn", (ev) => {
      recordedTurn = (ev as CustomEvent<{ deltaYaw: number }>).detail.deltaYaw;
    });

    const leftBtn = compass.querySelector<HTMLButtonElement>(".turn-left");
    expect(leftBtn).not.toBeNull();
    leftBtn!.click();
    expect(recordedTurn).toBeCloseTo(Math.PI / 2);

    recordedTurn = null;
    const rightBtn = compass.querySelector<HTMLButtonElement>(".turn-right");
    expect(rightBtn).not.toBeNull();
    rightBtn!.click();
    expect(recordedTurn).toBeCloseTo(-Math.PI / 2);
  });
});
