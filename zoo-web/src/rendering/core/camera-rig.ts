// src/rendering/core/camera-rig.ts

import * as THREE from "three";
import type { CameraMode, CameraRigPort } from "./scene-ports.js";
import type { WorldCoord3D } from "../../spatial/domain/spatial-types.js";

export interface CameraRigConfig {
  fov?: number;
  near?: number;
  far?: number;
  dampingFactor?: number;
  minDistance?: number;
  maxDistance?: number;
}

export class CameraRig implements CameraRigPort {
  public camera: THREE.PerspectiveCamera;
  public mode: CameraMode = "free_orbit";
  public target: THREE.Vector3 = new THREE.Vector3(0, 0, 100);

  // Spherical coordinates for orbit
  private spherical = new THREE.Spherical(420, Math.PI / 3, Math.PI / 4);
  private targetSpherical = new THREE.Spherical(420, Math.PI / 3, Math.PI / 4);

  private dampingFactor: number;
  private minDistance: number;
  private maxDistance: number;

  private isPointerDown = false;
  private previousPointerPosition = { x: 0, y: 0 };
  private panStart = { x: 0, y: 0 };
  private isRightMouseDown = false;

  constructor(
    width: number,
    height: number,
    config: CameraRigConfig = {}
  ) {
    this.dampingFactor = config.dampingFactor ?? 0.08;
    this.minDistance = config.minDistance ?? 100;
    this.maxDistance = config.maxDistance ?? 1200;

    const aspect = width / Math.max(1, height);
    this.camera = new THREE.PerspectiveCamera(
      config.fov ?? 45,
      aspect,
      config.near ?? 1,
      config.far ?? 5000
    );

    this.applySpherical();
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === "tactical_isometric") {
      this.targetSpherical.phi = Math.PI / 4; // 45 degrees
      this.targetSpherical.radius = 480;
    }
  }

  public focusOn(target: WorldCoord3D, transitionDurationMs: number = 400): void {
    this.target.set(target.x, target.y, target.z);
  }

  public rotateQuadrant(direction: "clockwise" | "counter_clockwise"): void {
    const delta = direction === "clockwise" ? Math.PI / 2 : -Math.PI / 2;
    this.targetSpherical.theta += delta;
  }

  public update(_deltaTimeMs: number): void {
    // Smooth dampening towards target spherical coordinates
    this.spherical.theta +=
      (this.targetSpherical.theta - this.spherical.theta) * this.dampingFactor;
    this.spherical.phi +=
      (this.targetSpherical.phi - this.spherical.phi) * this.dampingFactor;
    this.spherical.radius +=
      (this.targetSpherical.radius - this.spherical.radius) * this.dampingFactor;

    // Clamp phi to prevent gimbal lock
    this.spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, this.spherical.phi));
    this.spherical.radius = Math.max(
      this.minDistance,
      Math.min(this.maxDistance, this.spherical.radius)
    );

    this.applySpherical();
  }

  private applySpherical(): void {
    const offset = new THREE.Vector3().setFromSpherical(this.spherical);
    this.camera.position.copy(this.target).add(offset);
    this.camera.lookAt(this.target);
  }

  public handlePointerDown(e: PointerEvent): void {
    this.isPointerDown = true;
    this.isRightMouseDown = e.button === 2;
    this.previousPointerPosition = { x: e.clientX, y: e.clientY };
    this.panStart = { x: e.clientX, y: e.clientY };
  }

  public handlePointerMove(e: PointerEvent): boolean {
    if (!this.isPointerDown) return false;

    const deltaX = e.clientX - this.previousPointerPosition.x;
    const deltaY = e.clientY - this.previousPointerPosition.y;

    if (this.isRightMouseDown || e.shiftKey) {
      // Pan camera target
      const panSpeed = 0.4 * (this.spherical.radius / 500);
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();

      this.camera.matrix.extractBasis(right, up, new THREE.Vector3());
      this.target.addScaledVector(right, -deltaX * panSpeed);
      this.target.addScaledVector(up, deltaY * panSpeed);
    } else {
      // Orbit rotation
      const rotateSpeed = 0.005;
      this.targetSpherical.theta -= deltaX * rotateSpeed;
      this.targetSpherical.phi -= deltaY * rotateSpeed;
    }

    this.previousPointerPosition = { x: e.clientX, y: e.clientY };
    return Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2;
  }

  public handlePointerUp(): void {
    this.isPointerDown = false;
    this.isRightMouseDown = false;
  }

  public handleWheel(e: WheelEvent): void {
    e.preventDefault();
    const zoomSpeed = 0.35;
    this.targetSpherical.radius += e.deltaY * zoomSpeed;
    this.targetSpherical.radius = Math.max(
      this.minDistance,
      Math.min(this.maxDistance, this.targetSpherical.radius)
    );
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}
