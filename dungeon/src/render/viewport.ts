// src/render/viewport.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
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
      this.glbCache.set(filename, gltf.scene);
    }
    return this.glbCache.get(filename)!.clone();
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
        model.position.copy(
          resolveSlotPosition(entity.slot, state.zone.width, state.zone.depth)
        );
        roomGroup.add(model);
      } catch {
        // Fallback placeholder mesh if a .glb isn't placed in /public/assets yet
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
  }
}
