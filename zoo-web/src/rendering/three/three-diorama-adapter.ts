// src/rendering/three/three-diorama-adapter.ts

import * as THREE from "three";
import type { SceneRendererPort, RaycastHit } from "../core/scene-ports.js";
import type { GraphSnapshot, NodeId, EdgeId } from "../../core/domain/graph-types.js";
import type { WorldCoord3D } from "../../spatial/domain/spatial-types.js";
import { CameraRig } from "../core/camera-rig.js";
import { RenderLoop } from "../core/render-loop.js";
import { projectDiorama, type DioramaLayout } from "../../spatial/diorama-projector.js";
import { buildAllConduits } from "../../spatial/conduit-pathfinder-3d.js";
import { buildPedestalMesh } from "./diorama/pedestal-builder.js";
import { buildConduitMesh } from "./diorama/conduit-builder.js";
import { buildBarrierMesh } from "./diorama/barrier-builder.js";
import { DioramaBillboardManager } from "./diorama/billboard-manager.js";
import { computeTrajectory, evaluateTrajectory } from "../../spatial/trajectory-interpolator.js";

export class ThreeDioramaAdapter implements SceneRendererPort {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  public scene: THREE.Scene;
  public cameraRig: CameraRig;
  private renderLoop: RenderLoop;

  private groundMesh: THREE.Mesh | null = null;
  private pedestalsGroup = new THREE.Group();
  private conduitsGroup = new THREE.Group();
  private barriersGroup = new THREE.Group();
  private entitiesGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private billboardManager = new DioramaBillboardManager();

  private interactiveEntityMeshes: THREE.Object3D[] = [];
  private interactiveZoneMeshes: THREE.Object3D[] = [];
  private interactiveConduitMeshes: THREE.Object3D[] = [];

  private selectedNodeId: NodeId | null = null;
  private selectedEdgeId: EdgeId | null = null;
  private selectionRing: THREE.Mesh | null = null;

  private currentLayout: DioramaLayout | null = null;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();

  // Active animations (e.g. Parabolic jump)
  private activeTraversal: {
    entityId: NodeId;
    trajectory: ReturnType<typeof computeTrajectory>;
    elapsedMs: number;
    durationMs: number;
    onComplete?: () => void;
  } | null = null;

  constructor(width: number = 800, height: number = 600) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#050811"); // Atmospheric midnight zoo

    this.cameraRig = new CameraRig(width, height, {
      fov: 38,
      minDistance: 120,
      maxDistance: 1800
    });
    this.cameraRig.setMode("tactical_isometric");

    this.setupLighting();
    this.setupGroundPlane();

    this.scene.add(this.pedestalsGroup);
    this.scene.add(this.conduitsGroup);
    this.scene.add(this.barriersGroup);
    this.scene.add(this.entitiesGroup);
    this.scene.add(this.fxGroup);

    this.setupSelectionRing();

    this.renderLoop = new RenderLoop((deltaTimeMs, elapsedTimeMs) => {
      this.update(deltaTimeMs, elapsedTimeMs);
    });
  }

  private setupLighting(): void {
    const ambientLight = new THREE.AmbientLight(0xe2e8f0, 0.7);
    this.scene.add(ambientLight);

    // Main theatrical key light
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
    dirLight.position.set(160, 320, 200);
    dirLight.castShadow = true;
    this.scene.add(dirLight);

    // Blue fill rim light from opposite angle
    const rimLight = new THREE.DirectionalLight(0x0284c7, 0.6);
    rimLight.position.set(-180, 150, -180);
    this.scene.add(rimLight);
  }

  private setupGroundPlane(): void {
    const geom = new THREE.PlaneGeometry(320, 240);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.95,
      metalness: 0.1
    });
    this.groundMesh = new THREE.Mesh(geom, mat);
    this.groundMesh.position.y = -2.5;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Subtle grid helper on the ground
    const grid = new THREE.GridHelper(320, 26, 0x1e293b, 0x0f172a);
    grid.position.y = -2.48;
    this.scene.add(grid);
  }

  private setupSelectionRing(): void {
    const ringGeom = new THREE.RingGeometry(3.6, 4.4, 32);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.selectionRing = new THREE.Mesh(ringGeom, ringMat);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);
  }

  public async mount(container: HTMLElement): Promise<void> {
    this.container = container;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.cameraRig.resize(width, height);
    container.appendChild(this.renderer.domElement);

    this.renderLoop.start();
  }

  public unmount(): void {
    this.renderLoop.stop();
    if (this.renderer && this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }

  public setGraph(snapshot: GraphSnapshot): void {
    this.clearDioramaMeshes();

    const layout = projectDiorama(snapshot.nodes as any, snapshot.edges as any);
    this.currentLayout = layout;

    // 1. Build Pedestals
    for (const spec of layout.pedestals) {
      const pedestalGroup = buildPedestalMesh(spec);
      this.pedestalsGroup.add(pedestalGroup);

      // Floor mesh is first child
      if (pedestalGroup.children.length > 0) {
        this.interactiveZoneMeshes.push(pedestalGroup.children[0]);
      }
    }

    // 2. Build Conduits and Barriers
    const conduits = buildAllConduits(snapshot.edges as any, layout.pedestalMap);
    for (const conduitSpec of conduits) {
      const conduitMesh = buildConduitMesh(conduitSpec);
      this.conduitsGroup.add(conduitMesh);
      if (conduitMesh.children.length > 0) {
        this.interactiveConduitMeshes.push(conduitMesh.children[0]);
      }

      if (conduitSpec.barrierPosition) {
        const barrierMesh = buildBarrierMesh(conduitSpec);
        if (barrierMesh) {
          this.barriersGroup.add(barrierMesh);
        }
      }
    }

    // 3. Build Entities (Billboards)
    for (const entity of layout.entities) {
      const group = this.billboardManager.buildEntityMesh(entity);
      this.entitiesGroup.add(group);
      const sprite = group.children[0];
      if (sprite) {
        this.interactiveEntityMeshes.push(sprite);
      }
    }

    this.updateSelectionVisuals();
  }

  private clearDioramaMeshes(): void {
    const clearGroup = (group: THREE.Group) => {
      while (group.children.length > 0) {
        const child = group.children[0];
        this.disposeObject(child);
        group.remove(child);
      }
    };

    clearGroup(this.pedestalsGroup);
    clearGroup(this.conduitsGroup);
    clearGroup(this.barriersGroup);
    clearGroup(this.entitiesGroup);
    clearGroup(this.fxGroup);

    this.billboardManager.clear();
    this.interactiveEntityMeshes = [];
    this.interactiveZoneMeshes = [];
    this.interactiveConduitMeshes = [];
  }

  public setSelectedNode(nodeId: NodeId | null): void {
    this.selectedNodeId = nodeId;
    this.selectedEdgeId = null;
    this.updateSelectionVisuals();
  }

  public setSelectedEdge(edgeId: EdgeId | null): void {
    this.selectedEdgeId = edgeId;
    this.selectedNodeId = null;
    this.updateSelectionVisuals();
  }

  private updateSelectionVisuals(): void {
    if (!this.selectionRing) return;

    if (this.selectedNodeId !== null) {
      const entityGroup = this.billboardManager.getEntityGroup(this.selectedNodeId);
      if (entityGroup) {
        this.selectionRing.position.set(
          entityGroup.position.x,
          entityGroup.position.y + 0.1,
          entityGroup.position.z
        );
        this.selectionRing.visible = true;
        return;
      }
    }

    this.selectionRing.visible = false;
  }

  /**
   * Traversal animation along a 3D parabolic jump arc.
   */
  public animateTraversal(
    entityId: NodeId,
    from: WorldCoord3D,
    to: WorldCoord3D,
    durationMs: number = 420,
    onComplete?: () => void
  ): void {
    const trajectory = computeTrajectory(from, to, {
      entityId,
      peakHeight: 5.0,
      durationMs
    });

    this.activeTraversal = {
      entityId,
      trajectory,
      elapsedMs: 0,
      durationMs,
      onComplete
    };
  }

  public highlightPath(nodeIds: NodeId[], edgeIds: EdgeId[]): void {
    // Pulse highlight selected path in gold
    const edgeSet = new Set(edgeIds.map(String));
    for (const child of this.conduitsGroup.children) {
      const edgeId = String(child.userData?.edgeId);
      const tubeMesh = child.children[0] as THREE.Mesh;
      if (tubeMesh && tubeMesh.material) {
        const mat = tubeMesh.material as THREE.MeshStandardMaterial;
        if (edgeSet.has(edgeId)) {
          mat.emissive.setHex(0xfacc15);
          mat.emissiveIntensity = 0.8;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }
  }

  public pulseAction(edgeId: EdgeId, _kind: string = "traverse"): void {
    const target = this.conduitsGroup.children.find(
      (c) => String(c.userData?.edgeId) === String(edgeId)
    );
    if (!target) return;

    const tube = target.children[0] as THREE.Mesh;
    if (tube && tube.material) {
      const mat = tube.material as THREE.MeshStandardMaterial;
      const origEmissive = mat.emissive.getHex();
      mat.emissive.setHex(0x38bdf8);
      mat.emissiveIntensity = 1.2;

      setTimeout(() => {
        mat.emissive.setHex(origEmissive);
        mat.emissiveIntensity = 0;
      }, 500);
    }
  }

  public setInteractive(_interactive: boolean): void {}

  public raycast(clientX: number, clientY: number): RaycastHit | null {
    if (!this.container || !this.renderer) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.cameraRig.camera);

    // 1. Entities
    const entityHits = this.raycaster.intersectObjects(this.interactiveEntityMeshes, false);
    if (entityHits.length > 0) {
      const hit = entityHits[0];
      const entityId = hit.object.userData?.entityId;
      return {
        type: "node",
        id: entityId,
        point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        object: hit.object
      };
    }

    // 2. Conduits
    const conduitHits = this.raycaster.intersectObjects(this.interactiveConduitMeshes, false);
    if (conduitHits.length > 0) {
      const hit = conduitHits[0];
      const edgeId = hit.object.userData?.edgeId;
      return {
        type: "edge",
        id: edgeId,
        point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        object: hit.object
      };
    }

    // 3. Zone Pedestals
    const zoneHits = this.raycaster.intersectObjects(this.interactiveZoneMeshes, false);
    if (zoneHits.length > 0) {
      const hit = zoneHits[0];
      const zoneId = hit.object.userData?.zoneId;
      return {
        type: "node",
        id: zoneId,
        point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        object: hit.object
      };
    }

    return null;
  }

  public update(deltaTimeMs: number, elapsedTimeMs: number): void {
    this.cameraRig.update(deltaTimeMs);
    this.billboardManager.update(elapsedTimeMs / 1000);

    // Handle traversal animation if active
    if (this.activeTraversal) {
      this.activeTraversal.elapsedMs += deltaTimeMs;
      const t = Math.min(1, this.activeTraversal.elapsedMs / this.activeTraversal.durationMs);

      const currentPos = evaluateTrajectory(this.activeTraversal.trajectory, t);
      const group = this.billboardManager.getEntityGroup(this.activeTraversal.entityId);
      if (group) {
        group.position.set(currentPos.x, currentPos.y, currentPos.z);
      }

      if (t >= 1) {
        const onComplete = this.activeTraversal.onComplete;
        this.activeTraversal = null;
        if (onComplete) onComplete();
      }
    }

    // Pulse selection ring
    if (this.selectionRing && this.selectionRing.visible) {
      const scale = 1.0 + Math.sin(elapsedTimeMs * 0.005) * 0.08;
      this.selectionRing.scale.set(scale, scale, 1);
    }

    if (this.renderer) {
      this.renderer.render(this.scene, this.cameraRig.camera);
    }
  }

  public resize(width: number, height: number): void {
    if (this.renderer) {
      this.renderer.setSize(width, height);
    }
    this.cameraRig.resize(width, height);
  }

  public destroy(): void {
    this.unmount();
    this.clearDioramaMeshes();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }

  private disposeObject(obj: THREE.Object3D): void {
    if ((obj as THREE.Mesh).geometry) {
      (obj as THREE.Mesh).geometry.dispose();
    }
    if ((obj as THREE.Mesh).material) {
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat.dispose();
      }
    }
    for (const child of obj.children) {
      this.disposeObject(child);
    }
  }
}
