import * as THREE from "three";
import type { RoomState } from "../db/queries";
import type { RoomMaterials } from "./materials";

const TILE_SIZE = 2.0;
const WALL_HEIGHT = 4.0;
const WALL_THICKNESS = 0.4;
const DOOR_WIDTH = 2.2;
const DOOR_HEIGHT = 2.8;

const CARDINAL_WALLS = [
  { code: "N", dx: 0, dy: -1, rotY: 0 },
  { code: "E", dx: 1, dy: 0, rotY: -Math.PI / 2 },
  { code: "S", dx: 0, dy: 1, rotY: Math.PI },
  { code: "W", dx: -1, dy: 0, rotY: Math.PI / 2 },
] as const;

export function resolveSlotPosition(
  slot: string,
  width: number,
  depth: number
): THREE.Vector3 {
  const marginX = Math.max(1, width * 0.28);
  const marginZ = Math.max(1, depth * 0.28);

  switch (slot) {
    case "north_west":
      return new THREE.Vector3(-marginX, 0, -marginZ);
    case "north_east":
      return new THREE.Vector3(marginX, 0, -marginZ);
    case "south_west":
      return new THREE.Vector3(-marginX, 0, marginZ);
    case "south_east":
      return new THREE.Vector3(marginX, 0, marginZ);
    case "center":
    default:
      return new THREE.Vector3(0, 0, 0);
  }
}

// Deterministic micro-jitter per grid coordinate so flagstones look hand-laid
function tileJitter(ix: number, iz: number): number {
  const n = Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453;
  return ((n - Math.floor(n)) - 0.5) * 0.025;
}

export function buildRoomGroup(state: RoomState, mats: RoomMaterials): THREE.Group {
  const { width, depth } = state.zone;
  const group = new THREE.Group();
  group.name = `zone_${state.zone.id}`;

  // 1. Modular 2x2 Stone Floor Tiles
  const cols = Math.max(1, Math.round(width / TILE_SIZE));
  const rows = Math.max(1, Math.round(depth / TILE_SIZE));
  const tileGeo = new THREE.BoxGeometry(TILE_SIZE - 0.04, 0.2, TILE_SIZE - 0.04);

  for (let ix = 0; ix < cols; ix++) {
    for (let iz = 0; iz < rows; iz++) {
      const tile = new THREE.Mesh(tileGeo, mats.floorMat);
      tile.name = `floor_tile_${ix}_${iz}`;
      const wx = -width / 2 + TILE_SIZE / 2 + ix * TILE_SIZE;
      const wz = -depth / 2 + TILE_SIZE / 2 + iz * TILE_SIZE;
      tile.position.set(wx, -0.1 + tileJitter(ix, iz), wz);
      tile.receiveShadow = true;
      group.add(tile);
    }
  }

  // 2. Ceiling Slab
  const ceilingMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width + WALL_THICKNESS, 0.2, depth + WALL_THICKNESS),
    mats.ceilingMat
  );
  ceilingMesh.name = "ceiling";
  ceilingMesh.position.y = WALL_HEIGHT + 0.1;
  group.add(ceilingMesh);

  // 3. Four Corner Stone Pillars
  const pillarGeo = new THREE.BoxGeometry(0.55, WALL_HEIGHT, 0.55);
  const corners = [
    { name: "pillar_NW", x: -width / 2, z: -depth / 2 },
    { name: "pillar_NE", x: width / 2, z: -depth / 2 },
    { name: "pillar_SW", x: -width / 2, z: depth / 2 },
    { name: "pillar_SE", x: width / 2, z: depth / 2 },
  ];
  for (const c of corners) {
    const pillar = new THREE.Mesh(pillarGeo, mats.wallMat);
    pillar.name = c.name;
    pillar.position.set(c.x, WALL_HEIGHT / 2, c.z);
    group.add(pillar);
  }

  // 4. Four Cardinal Walls (solid or doorway cutout + jamb pillars)
  const jambPillarGeo = new THREE.BoxGeometry(0.32, DOOR_HEIGHT, 0.52);

  for (const wall of CARDINAL_WALLS) {
    const isNS = wall.code === "N" || wall.code === "S";
    const span = isNS ? width : depth;
    const dist = (isNS ? depth : width) / 2;

    const wallContainer = new THREE.Group();
    wallContainer.rotation.y = wall.rotY;
    wallContainer.position.set(wall.dx * dist, 0, wall.dy * dist);

    const exit = state.exits.find((e) => e.dx === wall.dx && e.dy === wall.dy);

    if (!exit) {
      const solidMesh = new THREE.Mesh(
        new THREE.BoxGeometry(span, WALL_HEIGHT, WALL_THICKNESS),
        mats.wallMat
      );
      solidMesh.name = `wall_${wall.code}_solid`;
      solidMesh.position.y = WALL_HEIGHT / 2;
      wallContainer.add(solidMesh);
    } else {
      const sideWidth = Math.max(0.5, (span - DOOR_WIDTH) / 2);

      const leftMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sideWidth, WALL_HEIGHT, WALL_THICKNESS),
        mats.wallMat
      );
      leftMesh.name = `wall_${wall.code}_left`;
      leftMesh.position.set(-(DOOR_WIDTH / 2 + sideWidth / 2), WALL_HEIGHT / 2, 0);
      wallContainer.add(leftMesh);

      const rightMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sideWidth, WALL_HEIGHT, WALL_THICKNESS),
        mats.wallMat
      );
      rightMesh.name = `wall_${wall.code}_right`;
      rightMesh.position.set(DOOR_WIDTH / 2 + sideWidth / 2, WALL_HEIGHT / 2, 0);
      wallContainer.add(rightMesh);

      const lintelHeight = WALL_HEIGHT - DOOR_HEIGHT;
      const lintelMesh = new THREE.Mesh(
        new THREE.BoxGeometry(DOOR_WIDTH, lintelHeight, WALL_THICKNESS),
        mats.wallMat
      );
      lintelMesh.name = `wall_${wall.code}_lintel`;
      lintelMesh.position.set(0, DOOR_HEIGHT + lintelHeight / 2, 0);
      wallContainer.add(lintelMesh);

      // Doorway frame jamb pillars
      const leftJamb = new THREE.Mesh(jambPillarGeo, mats.wallMat);
      leftJamb.name = `jamb_${wall.code}_left`;
      leftJamb.position.set(-DOOR_WIDTH / 2, DOOR_HEIGHT / 2, 0);
      wallContainer.add(leftJamb);

      const rightJamb = new THREE.Mesh(jambPillarGeo, mats.wallMat);
      rightJamb.name = `jamb_${wall.code}_right`;
      rightJamb.position.set(DOOR_WIDTH / 2, DOOR_HEIGHT / 2, 0);
      wallContainer.add(rightJamb);

      if (exit.locked) {
        const doorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(DOOR_WIDTH - 0.1, DOOR_HEIGHT - 0.05, 0.18),
          new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.85 })
        );
        doorMesh.name = `door_${wall.code}_locked`;
        doorMesh.position.set(0, DOOR_HEIGHT / 2, 0);
        wallContainer.add(doorMesh);
      }
    }

    while (wallContainer.children.length > 0) {
      group.attach(wallContainer.children[0]!);
    }
  }

  // 5. Glowing Exit Portal Dais (if this Zone is the level exit)
  if (state.zone.isExit) {
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.5, 0.14, 24),
      portalMat
    );
    dais.name = "exit_portal_dais";
    dais.position.set(0, 0.07, 0);
    group.add(dais);
  }

  return group;
}

export function disposeRoomGroup(group: THREE.Group) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose();
    }
  });
  group.clear();
}
