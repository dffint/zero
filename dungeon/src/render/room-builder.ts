import * as THREE from "three";
import type { RoomState } from "../db/queries";
import type { RoomMaterials } from "./materials";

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
    case "north_east":
      return new THREE.Vector3(marginX, 0, -marginZ);
    case "south_west":
      return new THREE.Vector3(-marginX, 0, marginZ);
    case "center":
    default:
      return new THREE.Vector3(0, 0, 0);
  }
}

export function buildRoomGroup(state: RoomState, mats: RoomMaterials): THREE.Group {
  const { width, depth } = state.zone;
  const group = new THREE.Group();
  group.name = `zone_${state.zone.id}`;

  // 1. Floor
  const floorGeo = new THREE.BoxGeometry(width, 0.2, depth);
  const floorMesh = new THREE.Mesh(floorGeo, mats.floorMat);
  floorMesh.name = "floor";
  floorMesh.position.y = -0.1;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 2. Four Cardinal Walls (with procedural doorway cutouts where exits exist)
  for (const wall of CARDINAL_WALLS) {
    const isNS = wall.code === "N" || wall.code === "S";
    const span = isNS ? width : depth;
    const dist = (isNS ? depth : width) / 2;

    const wallContainer = new THREE.Group();
    wallContainer.rotation.y = wall.rotY;
    wallContainer.position.set(wall.dx * dist, 0, wall.dy * dist);

    const exit = state.exits.find((e) => e.dx === wall.dx && e.dy === wall.dy);

    if (!exit) {
      const solidGeo = new THREE.BoxGeometry(span, WALL_HEIGHT, WALL_THICKNESS);
      const solidMesh = new THREE.Mesh(solidGeo, mats.wallMat);
      solidMesh.name = `wall_${wall.code}_solid`;
      solidMesh.position.y = WALL_HEIGHT / 2;
      solidMesh.castShadow = true;
      solidMesh.receiveShadow = true;
      group.attach(solidMesh);
      wallContainer.add(solidMesh);
    } else {
      const sideWidth = Math.max(0.5, (span - DOOR_WIDTH) / 2);

      // Left jamb
      const leftMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sideWidth, WALL_HEIGHT, WALL_THICKNESS),
        mats.wallMat
      );
      leftMesh.name = `wall_${wall.code}_left`;
      leftMesh.position.set(-(DOOR_WIDTH / 2 + sideWidth / 2), WALL_HEIGHT / 2, 0);
      wallContainer.add(leftMesh);

      // Right jamb
      const rightMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sideWidth, WALL_HEIGHT, WALL_THICKNESS),
        mats.wallMat
      );
      rightMesh.name = `wall_${wall.code}_right`;
      rightMesh.position.set(DOOR_WIDTH / 2 + sideWidth / 2, WALL_HEIGHT / 2, 0);
      wallContainer.add(rightMesh);

      // Top lintel above doorway
      const lintelHeight = WALL_HEIGHT - DOOR_HEIGHT;
      const lintelMesh = new THREE.Mesh(
        new THREE.BoxGeometry(DOOR_WIDTH, lintelHeight, WALL_THICKNESS),
        mats.wallMat
      );
      lintelMesh.name = `wall_${wall.code}_lintel`;
      lintelMesh.position.set(0, DOOR_HEIGHT + lintelHeight / 2, 0);
      wallContainer.add(lintelMesh);
    }

    // Reparent wall parts directly into root group so names are easily queryable
    while (wallContainer.children.length > 0) {
      group.attach(wallContainer.children[0]!);
    }
  }

  return group;
}

export function disposeRoomGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
    }
  });
  group.clear();
}
