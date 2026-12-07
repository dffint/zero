// src/rendering/three/diorama/billboard-manager.ts

import * as THREE from "three";
import type { NodeId } from "../../../core/domain/graph-types.js";
import type { DioramaEntityPosition } from "../../../spatial/diorama-projector.js";

export class DioramaBillboardManager {
  private entityGroups = new Map<NodeId, THREE.Group>();
  private initialYMap = new Map<NodeId, number>();
  private bouncePhaseMap = new Map<NodeId, number>();

  /**
   * Creates a high-DPI billboard texture for an entity.
   */
  public static createEntityTexture(entity: DioramaEntityPosition): THREE.Texture | null {
    if (typeof document === "undefined") {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      // Glow background badge for clarity
      const isAnimal = entity.label === "Animal";
      const isGuard = entity.label === "Guard";

      ctx.fillStyle = isAnimal
        ? "rgba(16, 185, 129, 0.25)"
        : isGuard
        ? "rgba(239, 68, 68, 0.25)"
        : "rgba(245, 158, 11, 0.25)";
      ctx.beginPath();
      ctx.arc(128, 110, 80, 0, Math.PI * 2);
      ctx.fill();

      // Big Emoji
      ctx.font = "80px -apple-system, BlinkMacSystemFont, 'Segoe UI Emoji', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(entity.emoji || "📍", 128, 105);

      // Name banner at bottom
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.roundRect(28, 195, 200, 45, 12);
      ctx.fill();

      ctx.strokeStyle = isAnimal ? "#34d399" : isGuard ? "#f87171" : "#fbbf24";
      ctx.lineWidth = 3;
      ctx.roundRect(28, 195, 200, 45, 12);
      ctx.stroke();

      ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(entity.name, 128, 218);

      // Carried items mini badge
      if (entity.carriedItems && entity.carriedItems.length > 0) {
        const itemEmoji = String(entity.carriedItems[0].props?.emoji || "🎒");
        ctx.font = "32px 'Segoe UI Emoji', sans-serif";
        ctx.fillText(itemEmoji, 210, 60);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    return texture;
  }

  /**
   * Builds an entity billboard group with sprite, shadow, and selection halo.
   */
  public buildEntityMesh(entity: DioramaEntityPosition): THREE.Group {
    const group = new THREE.Group();
    group.name = `entity_${entity.entityId}`;
    group.userData = { entityId: entity.entityId, entity };

    const texture = DioramaBillboardManager.createEntityTexture(entity);
    const spriteMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true
    });

    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(10, 10, 1);
    sprite.position.set(0, 5, 0); // elevated so base rests near ground
    sprite.userData = { entityId: entity.entityId, isEntity: true };
    group.add(sprite);

    // Drop shadow disc on floor
    const shadowGeom = new THREE.CircleGeometry(2.5, 16);
    shadowGeom.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    const shadow = new THREE.Mesh(shadowGeom, shadowMat);
    shadow.position.set(0, 0.05, 0);
    group.add(shadow);

    // Position at world coordinate
    group.position.set(entity.coord.x, entity.coord.y, entity.coord.z);

    this.entityGroups.set(entity.entityId, group);
    this.initialYMap.set(entity.entityId, entity.coord.y);
    this.bouncePhaseMap.set(entity.entityId, Math.random() * Math.PI * 2);

    return group;
  }

  /**
   * Updates breathing vertical oscillation on all entity billboard sprites.
   */
  public update(timeSeconds: number): void {
    for (const [entityId, group] of this.entityGroups.entries()) {
      const baseY = this.initialYMap.get(entityId) ?? 0;
      const phase = this.bouncePhaseMap.get(entityId) ?? 0;
      const bounce = Math.sin(timeSeconds * 3.5 + phase) * 0.25;

      const sprite = group.children[0];
      if (sprite) {
        sprite.position.y = 5 + bounce;
      }
    }
  }

  public getEntityGroup(entityId: NodeId): THREE.Group | undefined {
    return this.entityGroups.get(entityId);
  }

  public clear(): void {
    this.entityGroups.clear();
    this.initialYMap.clear();
    this.bouncePhaseMap.clear();
  }
}
