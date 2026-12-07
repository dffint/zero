// src/rendering/three/three-strata-adapter.ts

import * as THREE from "three";
import type { SceneRendererPort, RaycastHit } from "../core/scene-ports.js";
import type { GraphSnapshot, NodeId, EdgeId } from "../../core/domain/graph-types.js";
import { CameraRig } from "../core/camera-rig.js";
import { RenderLoop } from "../core/render-loop.js";
import { computeStrataLayout } from "../../spatial/strata-projector.js";
import {
  createStrataGridPlanes,
  createNodeMeshGroup,
  createEdgeMesh
} from "./strata/strata-graph-mesh.js";

export class ThreeStrataAdapter implements SceneRendererPort {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  public cameraRig: CameraRig;
  private renderLoop: RenderLoop;

  private nodesGroup = new THREE.Group();
  private edgesGroup = new THREE.Group();
  private gridGroup: THREE.Group | null = null;
  private selectionHalo: THREE.Mesh | null = null;

  private interactiveNodeMeshes: THREE.Mesh[] = [];
  private interactiveEdgeMeshes: THREE.Mesh[] = [];

  private selectedNodeId: NodeId | null = null;
  private selectedEdgeId: EdgeId | null = null;

  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();

  constructor(width: number = 800, height: number = 600) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#020617"); // Deep sci-fi slate

    this.cameraRig = new CameraRig(width, height, {
      fov: 45,
      minDistance: 80,
      maxDistance: 1500
    });

    this.setupLighting();

    this.gridGroup = createStrataGridPlanes();
    this.scene.add(this.gridGroup);
    this.scene.add(this.edgesGroup);
    this.scene.add(this.nodesGroup);

    this.createSelectionHalo();

    this.renderLoop = new RenderLoop((deltaTimeMs, elapsedTimeMs) => {
      this.update(deltaTimeMs, elapsedTimeMs);
    });
  }

  private setupLighting(): void {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    this.scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dirLight1.position.set(200, 400, 300);
    this.scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xf59e0b, 0.8);
    dirLight2.position.set(-200, -200, 200);
    this.scene.add(dirLight2);
  }

  private createSelectionHalo(): void {
    const haloGeom = new THREE.RingGeometry(14, 17, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.selectionHalo = new THREE.Mesh(haloGeom, haloMat);
    this.selectionHalo.visible = false;
    this.scene.add(this.selectionHalo);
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
    this.clearGraphMeshes();

    const layout = computeStrataLayout(snapshot);

    // Build edges
    for (const edge of layout.edges) {
      const mesh = createEdgeMesh(edge);
      this.edgesGroup.add(mesh);
      this.interactiveEdgeMeshes.push(mesh);
    }

    // Build nodes
    for (const node of layout.nodes) {
      const group = createNodeMeshGroup(node);
      this.nodesGroup.add(group);
      const sphere = group.userData.sphereMesh as THREE.Mesh;
      if (sphere) {
        this.interactiveNodeMeshes.push(sphere);
      }
    }

    // Update selection halo position if selected node exists
    this.updateSelectionVisuals();
  }

  private clearGraphMeshes(): void {
    // Clear nodes
    while (this.nodesGroup.children.length > 0) {
      const obj = this.nodesGroup.children[0];
      this.disposeObject(obj);
      this.nodesGroup.remove(obj);
    }
    this.interactiveNodeMeshes = [];

    // Clear edges
    while (this.edgesGroup.children.length > 0) {
      const obj = this.edgesGroup.children[0];
      this.disposeObject(obj);
      this.edgesGroup.remove(obj);
    }
    this.interactiveEdgeMeshes = [];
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
    if (!this.selectionHalo) return;

    if (this.selectedNodeId !== null) {
      const targetGroup = this.nodesGroup.children.find(
        (g) => String(g.userData?.nodeId) === String(this.selectedNodeId)
      );
      if (targetGroup) {
        this.selectionHalo.position.copy(targetGroup.position);
        this.selectionHalo.visible = true;
        return;
      }
    }

    this.selectionHalo.visible = false;
  }

  public raycast(clientX: number, clientY: number): RaycastHit | null {
    if (!this.container || !this.renderer) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.cameraRig.camera);

    // 1. Check interactive nodes
    const nodeIntersects = this.raycaster.intersectObjects(this.interactiveNodeMeshes, false);
    if (nodeIntersects.length > 0) {
      const hit = nodeIntersects[0];
      const nodeId = hit.object.userData?.nodeId;
      return {
        kind: "entity_avatar",
        targetId: nodeId,
        worldPoint: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        rawElement: hit.object.userData?.node
      };
    }

    // 2. Check interactive edges
    const edgeIntersects = this.raycaster.intersectObjects(this.interactiveEdgeMeshes, false);
    if (edgeIntersects.length > 0) {
      const hit = edgeIntersects[0];
      const edgeId = hit.object.userData?.edgeId;
      return {
        kind: "conduit",
        targetId: edgeId,
        worldPoint: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        rawElement: hit.object.userData?.edge
      };
    }

    return null;
  }

  public resize(width: number, height: number): void {
    if (!this.renderer) return;
    this.renderer.setSize(width, height);
    this.cameraRig.resize(width, height);
  }

  public render(deltaTimeMs: number): void {
    this.update(deltaTimeMs, performance.now());
  }

  private update(deltaTimeMs: number, elapsedTimeMs: number): void {
    this.cameraRig.update(deltaTimeMs);

    // Animate selection halo pulsing
    if (this.selectionHalo && this.selectionHalo.visible) {
      const scale = 1.0 + Math.sin(elapsedTimeMs * 0.006) * 0.12;
      this.selectionHalo.scale.set(scale, scale, 1.0);
    }

    if (this.renderer) {
      this.renderer.render(this.scene, this.cameraRig.camera);
    }
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
      if ((child as THREE.Mesh).material) {
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else {
          mat.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.unmount();
    this.clearGraphMeshes();
    if (this.gridGroup) {
      this.disposeObject(this.gridGroup);
    }
    if (this.selectionHalo) {
      this.disposeObject(this.selectionHalo);
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
