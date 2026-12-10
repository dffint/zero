// src/render/viewport.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";
import { createDungeonMaterials, type RoomMaterials } from "./materials";
import { buildRoomGroup, disposeRoomGroup, resolveSlotPosition } from "./room-builder";

export const TARGET_HEIGHTS: Record<string, number> = {
  npc: 3.0,
  prop: 1.5,
  item: 0.7,
};

export class DungeonViewport extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;
  private scene = new THREE.Scene();
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private loader = new GLTFLoader();
  private rawGlbCache = new Map<string, THREE.Group>();
  private glbCache = new Map<string, THREE.Group>();
  private currentRoomGroup: THREE.Group | null = null;
  private materialsByBiome = new Map<string, RoomMaterials>();
  private torchLight!: THREE.PointLight;
  private targetPos = new THREE.Vector3(0, 1.75, 2.7);
  private targetYaw = 0; // 0 = North (-Z), -PI/2 = East (+X), PI = South (+Z), PI/2 = West (-X)
  private lastMoveDir: { dx: number; dy: number } = { dx: 0, dy: -1 };
  private renderSeq = 0;

  constructor() {
    super();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.setupThree();

    this.bus.addEventListener("state-changed", (ev) => {
      const detail = (ev as CustomEvent<{ moveDir?: { dx: number; dy: number } }>).detail;
      if (detail?.moveDir) {
        this.lastMoveDir = detail.moveDir;
      }
      void this.renderCurrentRoom();
    });

    this.bus.addEventListener("camera-turn", (ev) => {
      const detail = (ev as CustomEvent<{ deltaYaw: number }>).detail;
      this.targetYaw += detail.deltaYaw;
      this.bus.emitCameraHeading(this.targetYaw);
    });
  }

  getYaw(): number {
    return this.targetYaw;
  }

  private setupThree() {
    const width = this.clientWidth || 800;
    const height = this.clientHeight || 500;

    this.scene.background = new THREE.Color(0x111215);
    this.scene.fog = new THREE.FogExp2(0x111215, 0.045);

    this.camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 100);
    this.camera.rotation.order = "YXZ";
    this.camera.position.copy(this.targetPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.appendChild(this.renderer.domElement);

    // Atmospheric torch + cool ambient fill
    const hemi = new THREE.HemisphereLight(0x8fa8c8, 0x2b241d, 0.8);
    this.scene.add(hemi);

    this.torchLight = new THREE.PointLight(0xff944d, 18, 18);
    this.torchLight.position.set(0, 3.2, 0);
    this.scene.add(this.torchLight);

    let lastTime = performance.now();
    const targetQuat = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, "YXZ");

    const animate = (now: number) => {
      requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Smoothly glide position and yaw rotation
      this.camera.position.lerp(this.targetPos, 1 - Math.exp(-10 * dt));
      euler.set(-0.06, this.targetYaw, 0); // Slight downward tilt (-0.06 rad) to frame floor + NPCs
      targetQuat.setFromEuler(euler);
      this.camera.quaternion.slerp(targetQuat, 1 - Math.exp(-12 * dt));

      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(animate);
  }

  private async loadGlb(filename: string, targetHeight = 3.0): Promise<THREE.Object3D> {
    const cacheKey = `${filename}:${targetHeight}`;
    if (!this.glbCache.has(cacheKey)) {
      let raw = this.rawGlbCache.get(filename);
      if (!raw) {
        const gltf = await this.loader.loadAsync(`/assets/${filename}`);
        raw = gltf.scene;
        this.rawGlbCache.set(filename, raw);
      }

      // Clone from raw and auto-normalize height to targetHeight units, feet flush on y = 0
      const model = SkeletonUtils.clone(raw);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0) {
        const scale = targetHeight / size.y;
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale;
      }

      this.glbCache.set(cacheKey, model);
    }

    // SkeletonUtils.clone preserves bone rigs on animated/rigged .glb characters
    return SkeletonUtils.clone(this.glbCache.get(cacheKey)!);
  }

  private computeEntryPose(width: number, depth: number, dx: number, dy: number) {
    const eyeY = 1.75;
    const inset = 1.3;

    if (dx === 1 && dy === 0) {
      // Walked East -> stand inside West entrance facing East
      return { pos: new THREE.Vector3(-width / 2 + inset, eyeY, 0), yaw: -Math.PI / 2 };
    }
    if (dx === 0 && dy === 1) {
      // Walked South -> stand inside North entrance facing South
      return { pos: new THREE.Vector3(0, eyeY, -depth / 2 + inset), yaw: Math.PI };
    }
    if (dx === -1 && dy === 0) {
      // Walked West -> stand inside East entrance facing West
      return { pos: new THREE.Vector3(width / 2 - inset, eyeY, 0), yaw: Math.PI / 2 };
    }
    // Default / Walked North -> stand inside South entrance facing North
    return { pos: new THREE.Vector3(0, eyeY, depth / 2 - inset), yaw: 0 };
  }

  async renderCurrentRoom() {
    const seq = ++this.renderSeq;
    const state = await this.repo.getRoomState();
    if (seq !== this.renderSeq) return;

    if (this.currentRoomGroup) {
      this.scene.remove(this.currentRoomGroup);
      disposeRoomGroup(this.currentRoomGroup);
    }

    let mats = this.materialsByBiome.get(state.zone.biome);
    if (!mats) {
      mats = createDungeonMaterials(state.zone.biome);
      this.materialsByBiome.set(state.zone.biome, mats);
    }

    this.torchLight.color.setHex(mats.torchColor);

    const roomGroup = buildRoomGroup(state, mats);

    // Place .glb entities and teammates into their semantic slots
    const renderables = [...state.entities, ...(state.teammates ?? [])];

    for (const entity of renderables) {
      const targetHeight = (entity.kind && TARGET_HEIGHTS[entity.kind]) ?? 3.0;
      try {
        const model = await this.loadGlb(entity.glb, targetHeight);
        if (seq !== this.renderSeq) {
          disposeRoomGroup(roomGroup);
          return;
        }
        const pos = resolveSlotPosition(entity.slot, state.zone.width, state.zone.depth);
        model.position.x += pos.x;
        model.position.z += pos.z;
        model.lookAt(0, model.position.y, 0);
        roomGroup.add(model);
      } catch (err) {
        console.warn(`Failed to load /assets/${entity.glb}:`, err);
        const radius = Math.min(0.35, targetHeight * 0.2);
        const placeholder = new THREE.Mesh(
          new THREE.CapsuleGeometry(radius, Math.max(0.2, targetHeight - radius * 2)),
          new THREE.MeshStandardMaterial({ color: 0xc97b42 })
        );
        const pos = resolveSlotPosition(entity.slot, state.zone.width, state.zone.depth);
        placeholder.position.set(pos.x, targetHeight / 2, pos.z);
        roomGroup.add(placeholder);
      }
    }

    if (seq !== this.renderSeq) {
      disposeRoomGroup(roomGroup);
      return;
    }

    this.currentRoomGroup = roomGroup;
    this.scene.add(roomGroup);

    const pose = this.computeEntryPose(
      state.zone.width,
      state.zone.depth,
      this.lastMoveDir.dx,
      this.lastMoveDir.dy
    );
    this.targetPos.copy(pose.pos);
    this.targetYaw = pose.yaw;
    this.camera.position.copy(pose.pos);
    this.bus.emitCameraHeading(this.targetYaw);
  }
}
