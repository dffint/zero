// src/render/viewport.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";
import { createDungeonMaterials, type RoomMaterials } from "./materials";
import { buildRoomGroup, disposeRoomGroup, resolveSlotPosition } from "./room-builder";

export class DungeonViewport extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;
  private scene = new THREE.Scene();
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private loader = new GLTFLoader();
  private glbCache = new Map<string, THREE.Group>();
  private currentRoomGroup: THREE.Group | null = null;
  private materialsByBiome = new Map<string, RoomMaterials>();

  constructor() {
    super();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.setupThree();
    this.bus.addEventListener("state-changed", () => void this.renderCurrentRoom());
  }

  private setupThree() {
    const width = this.clientWidth || 800;
    const height = this.clientHeight || 500;

    this.scene.background = new THREE.Color(0x111215);
    this.scene.fog = new THREE.FogExp2(0x111215, 0.045);

    this.camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 100);
    // Elevated "blobber" perspective looking into the room
    this.camera.position.set(0, 5.2, 6.2);
    this.camera.lookAt(0, 1.0, -1.0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.appendChild(this.renderer.domElement);

    // Atmospheric torch + cool ambient fill
    const hemi = new THREE.HemisphereLight(0x8fa8c8, 0x2b241d, 0.8);
    this.scene.add(hemi);

    const torch = new THREE.PointLight(0xff944d, 18, 18);
    torch.position.set(0, 3.2, 0);
    this.scene.add(torch);

    const animate = () => {
      requestAnimationFrame(animate);
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  private async loadGlb(filename: string): Promise<THREE.Object3D> {
    if (!this.glbCache.has(filename)) {
      const gltf = await this.loader.loadAsync(`/assets/${filename}`);
      const model = gltf.scene;

      // Auto-normalize height to ~1.8 units and sit feet flush on y = 0
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0) {
        const scale = 1.8 / size.y;
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale;
      }

      this.glbCache.set(filename, model);
    }

    // SkeletonUtils.clone preserves bone rigs on animated/rigged .glb characters
    return SkeletonUtils.clone(this.glbCache.get(filename)!);
  }

  private updateCameraForRoom(width: number, depth: number, dx = 0, dy = -1) {
    const eyeY = 1.75;
    const inset = 1.2; // Stand 1.2 units inside the doorway you just entered

    if (dx === 1 && dy === 0) {
      // Entered heading East -> stand at West wall, look East
      this.camera.position.set(-width / 2 + inset, eyeY, 0);
      this.camera.lookAt(width / 2, 1.5, 0);
    } else if (dx === 0 && dy === 1) {
      // Entered heading South -> stand at North wall, look South
      this.camera.position.set(0, eyeY, -depth / 2 + inset);
      this.camera.lookAt(0, 1.5, depth / 2);
    } else if (dx === -1 && dy === 0) {
      // Entered heading West -> stand at East wall, look West
      this.camera.position.set(width / 2 - inset, eyeY, 0);
      this.camera.lookAt(-width / 2, 1.5, 0);
    } else {
      // Default / Entered heading North -> stand at South wall, look North
      this.camera.position.set(0, eyeY, depth / 2 - inset);
      this.camera.lookAt(0, 1.5, -depth / 2);
    }
  }

  async renderCurrentRoom() {
    const state = await this.repo.getRoomState();

    if (this.currentRoomGroup) {
      this.scene.remove(this.currentRoomGroup);
      disposeRoomGroup(this.currentRoomGroup);
    }

    let mats = this.materialsByBiome.get(state.zone.biome);
    if (!mats) {
      mats = createDungeonMaterials(state.zone.biome);
      this.materialsByBiome.set(state.zone.biome, mats);
    }

    const roomGroup = buildRoomGroup(state, mats);

    // Place .glb entities into their semantic slots
    for (const entity of state.entities) {
      try {
        const model = await this.loadGlb(entity.glb);
        const pos = resolveSlotPosition(entity.slot, state.zone.width, state.zone.depth);
        model.position.x += pos.x;
        model.position.z += pos.z;
        roomGroup.add(model);
      } catch (err) {
        console.warn(`Failed to load /assets/${entity.glb}:`, err);
        const placeholder = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.35, 1.0),
          new THREE.MeshStandardMaterial({ color: 0xc97b42 })
        );
        const pos = resolveSlotPosition(entity.slot, state.zone.width, state.zone.depth);
        placeholder.position.set(pos.x, 0.85, pos.z);
        roomGroup.add(placeholder);
      }
    }

    this.currentRoomGroup = roomGroup;
    this.scene.add(roomGroup);
    this.updateCameraForRoom(state.zone.width, state.zone.depth);
  }
}
