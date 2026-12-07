// test/unit/ddd-domain-models.test.ts
import { describe, expect, it } from "bun:test";
import type {
  GraphSnapshot,
  AnimalNodeProps,
  ZoneNodeProps
} from "../../src/core/domain/graph-types.js";
import type {
  WorldCoord3D,
  DioramaPedestalSpec,
  ConduitSplineSpec,
  StrataNodePosition
} from "../../src/spatial/domain/spatial-types.js";
import type { SceneRendererPort } from "../../src/rendering/core/scene-ports.js";

describe("DDD 3D Architecture Domain Models", () => {
  it("instantiates and validates typed GraphSnapshot aggregate", () => {
    const mockSnapshot: GraphSnapshot = {
      nodes: [
        {
          id: 1,
          label: "Zone",
          labels: ["Zone"],
          props: {
            name: "Main Plaza",
            emoji: "🦁",
            biome: "plaza",
            isExit: false
          } as ZoneNodeProps
        },
        {
          id: 2,
          label: "Animal",
          labels: ["Animal"],
          props: {
            name: "Milo",
            species: "Monkey",
            emoji: "🐒",
            trait: "climber",
            escaped: false
          } as AnimalNodeProps
        }
      ],
      edges: [
        {
          id: 101,
          source: 2,
          target: 1,
          type: "IN_ZONE",
          props: {}
        }
      ],
      durationMs: 0.28
    };

    expect(mockSnapshot.nodes.length).toBe(2);
    expect(mockSnapshot.edges.length).toBe(1);
    expect(mockSnapshot.nodes[1].props.name).toBe("Milo");
  });

  it("constructs valid DioramaPedestalSpec and ports", () => {
    const center: WorldCoord3D = { x: 10.5, y: 0.0, z: -15.0 };
    const pedestal: DioramaPedestalSpec = {
      zoneId: 1,
      name: "Main Plaza",
      biome: "plaza",
      isExit: false,
      center,
      dimensions: { width: 8.0, depth: 8.0, height: 2.0 },
      elevation: 1.5,
      bevelSize: 0.4,
      ports: {
        north: { x: 10.5, y: 1.5, z: -19.0 },
        south: { x: 10.5, y: 1.5, z: -11.0 },
        east: { x: 14.5, y: 1.5, z: -15.0 },
        west: { x: 6.5, y: 1.5, z: -15.0 }
      }
    };

    expect(pedestal.name).toBe("Main Plaza");
    expect(pedestal.ports.north.z).toBe(-19.0);
    expect(pedestal.dimensions.width).toBe(8.0);
  });

  it("constructs valid ConduitSplineSpec with elevation profile", () => {
    const conduit: ConduitSplineSpec = {
      edgeId: 201,
      sourceZoneId: 1,
      targetZoneId: 2,
      edgeType: "CONNECTS_TO",
      traitRequired: "climber",
      lockType: null,
      isLocked: false,
      elevationProfile: "climber_catwalk",
      controlPoints: [
        { x: 10.5, y: 1.5, z: -11.0 },
        { x: 10.5, y: 12.0, z: -5.0 },
        { x: 10.5, y: 1.5, z: 1.0 }
      ],
      midPoint: { x: 10.5, y: 12.0, z: -5.0 },
      barrierPosition: null
    };

    expect(conduit.elevationProfile).toBe("climber_catwalk");
    expect(conduit.controlPoints.length).toBe(3);
    expect(conduit.midPoint.y).toBe(12.0);
  });

  it("constructs valid StrataNodePosition for holographic graph", () => {
    const strataNode: StrataNodePosition = {
      nodeId: 2,
      label: "Animal",
      name: "Milo",
      emoji: "🐒",
      strataLayer: 1,
      coord: { x: 0, y: 0, z: 80 },
      colorHex: "#f59e0b",
      radius: 4.5
    };

    expect(strataNode.strataLayer).toBe(1);
    expect(strataNode.coord.z).toBe(80);
    expect(strataNode.colorHex).toBe("#f59e0b");
  });

  it("satisfies SceneRendererPort interface contract with mock adapter", () => {
    class MockSceneAdapter implements SceneRendererPort {
      public isMounted = false;
      public disposed = false;
      public snapshot: GraphSnapshot | null = null;

      async mount(_container: HTMLElement): Promise<void> {
        this.isMounted = true;
      }
      unmount(): void {
        this.isMounted = false;
      }
      setGraph(snapshot: GraphSnapshot): void {
        this.snapshot = snapshot;
      }
      resize(_width: number, _height: number): void {}
      render(_deltaTimeMs: number): void {}
      dispose(): void {
        this.disposed = true;
      }
    }

    const adapter = new MockSceneAdapter();
    expect(adapter.isMounted).toBe(false);
    adapter.setGraph({ nodes: [], edges: [] });
    expect(adapter.snapshot?.nodes.length).toBe(0);
    adapter.dispose();
    expect(adapter.disposed).toBe(true);
  });
});
