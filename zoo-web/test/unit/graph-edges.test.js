import { describe, it, expect } from "bun:test";
import {
  pointToSegmentDistance,
  getQuadBezierPoint,
  distanceToQuadBezier,
  inferRelationship
} from "../../src/components/graph/edge-geometry.js";
import {
  areEdgesSymmetric,
  analyzeEdgeLayout,
  buildEdgeTooltip,
  formatMultiLineEdgeCypher,
  buildEdgeMatchQuery
} from "../../src/components/graph/edge-renderer.js";

describe("Graph X-Ray Edge Geometry & Inference", () => {
  it("computes point-to-segment distance accurately", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    expect(pointToSegmentDistance({ x: 50, y: 10 }, a, b)).toBeCloseTo(10);
    expect(pointToSegmentDistance({ x: -10, y: 0 }, a, b)).toBeCloseTo(10);
    expect(pointToSegmentDistance({ x: 110, y: 0 }, a, b)).toBeCloseTo(10);
  });

  it("computes quadratic bezier coordinates at t=0, t=0.5, t=1", () => {
    const p0 = { x: 0, y: 0 };
    const p1 = { x: 50, y: 100 };
    const p2 = { x: 100, y: 0 };

    const start = getQuadBezierPoint(p0, p1, p2, 0);
    expect(start.x).toBe(0);
    expect(start.y).toBe(0);

    const mid = getQuadBezierPoint(p0, p1, p2, 0.5);
    expect(mid.x).toBe(50);
    expect(mid.y).toBe(50);

    const end = getQuadBezierPoint(p0, p1, p2, 1);
    expect(end.x).toBe(100);
    expect(end.y).toBe(0);
  });

  it("infers schema auto-detection relationships on Shift-Drag", () => {
    const zone1 = { id: 1, label: "Zone", name: "Plaza" };
    const zone2 = { id: 2, label: "Zone", name: "Reservoir" };
    const milo = { id: 3, label: "Animal", name: "Milo" };
    const brutus = { id: 4, label: "Animal", name: "Brutus" };
    const banana = { id: 5, label: "Item", name: "Banana" };
    const guard = { id: 6, label: "Guard", name: "Officer Karl" };
    const safe = { id: 7, label: "Container", name: "Wall Safe" };

    expect(inferRelationship(zone1, zone2)).toEqual({ type: "CONNECTS_TO" });
    expect(inferRelationship(milo, zone1)).toEqual({ type: "IN_ZONE" });
    expect(inferRelationship(guard, zone1)).toEqual({ type: "IN_ZONE" });
    expect(inferRelationship(safe, zone1)).toEqual({ type: "IN_ZONE" });
    expect(inferRelationship(zone1, safe)).toEqual({ type: "IN_ZONE", reverse: true });
    expect(inferRelationship(banana, zone1)).toEqual({ type: "IN_ZONE" });
    expect(inferRelationship(banana, milo)).toEqual({ type: "CARRIES", reverse: true });
    expect(inferRelationship(safe, banana)).toEqual({ type: "CARRIES" });
    expect(inferRelationship(banana, safe)).toEqual({ type: "CARRIES", reverse: true });
    expect(inferRelationship(milo, brutus)).toEqual({ type: "ALLIED_WITH" });

    // Animal to Item returns micro-popover options
    const animalItem = inferRelationship(milo, banana);
    expect(animalItem.type).toBe("AMBIGUOUS_ANIMAL_ITEM");
    expect(animalItem.options).toEqual(["CARRIES", "WANTS"]);
  });
});

describe("Graph X-Ray Edge Layout & Symmetry Analysis", () => {
  it("detects symmetric bidirectional passages", () => {
    const edgeA = { id: "e1", type: "CONNECTS_TO", source: 1, target: 2, props: {} };
    const edgeB = { id: "e2", type: "CONNECTS_TO", source: 2, target: 1, props: {} };
    expect(areEdgesSymmetric(edgeA, edgeB)).toBe(true);
  });

  it("detects asymmetric passages (e.g. Level 5 Plaza <-> Reservoir)", () => {
    const climberEdge = {
      id: "e1",
      type: "CONNECTS_TO",
      source: 1,
      target: 2,
      props: { trait: "climber" }
    };
    const aquaticEdge = {
      id: "e2",
      type: "CONNECTS_TO",
      source: 2,
      target: 1,
      props: { trait: "aquatic" }
    };
    expect(areEdgesSymmetric(climberEdge, aquaticEdge)).toBe(false);

    const nodeMap = new Map([
      [1, { id: 1, x: 100, y: 100 }],
      [2, { id: 2, x: 300, y: 100 }]
    ]);

    const layout = analyzeEdgeLayout([climberEdge, aquaticEdge], nodeMap);
    expect(layout.length).toBe(1);
    expect(layout[0].kind).toBe("curved_pair");
  });

  it("formats Cypher syntax tooltips with properties", () => {
    const sNode = { label: "Animal", name: "Milo" };
    const tNode = { label: "Item", name: "Banana" };
    const edge = { type: "CARRIES", props: {} };

    expect(buildEdgeTooltip(edge, sNode, tNode)).toBe(
      '(:Animal {name:"Milo"})-[:CARRIES]->(:Item {name:"Banana"})'
    );

    const zoneA = { label: "Zone", name: "Plaza" };
    const zoneB = { label: "Zone", name: "Exit" };
    const lockedEdge = {
      type: "CONNECTS_TO",
      props: { locked: true, mechanism: "keycard-red" }
    };

    expect(buildEdgeTooltip(lockedEdge, zoneA, zoneB)).toBe(
      '(:Zone {name:"Plaza"})-[:CONNECTS_TO {locked:true, mechanism:"keycard-red"}]->(:Zone {name:"Exit"})'
    );
  });

  it("formats multi-line Cypher snippets and valid REPL MATCH queries", () => {
    const zoneA = { label: "Zone", name: "Primate Enclosure" };
    const zoneB = { label: "Zone", name: "Maintenance Plaza" };
    const edge = {
      type: "CONNECTS_TO",
      props: { locked: true, gateId: "north_gate" }
    };

    const snippet = formatMultiLineEdgeCypher(edge, zoneA, zoneB);
    expect(snippet).toContain('(:Zone {name: "Primate Enclosure"})');
    expect(snippet).toContain('-[:CONNECTS_TO {locked: true, gateId: "north_gate"}]->');
    expect(snippet).toContain('(:Zone {name: "Maintenance Plaza"})');

    const matchQuery = buildEdgeMatchQuery(edge, zoneA, zoneB);
    expect(matchQuery).toBe(
      'MATCH (s:Zone {name: "Primate Enclosure"})-[r:CONNECTS_TO]->(t:Zone {name: "Maintenance Plaza"}) RETURN s, r, t;'
    );
  });
});
