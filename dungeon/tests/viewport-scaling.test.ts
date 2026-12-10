import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { TARGET_HEIGHTS } from "../src/render/viewport";

describe("GLB Entity Scaling", () => {
  test("defines distinct target heights per entity kind", () => {
    expect(TARGET_HEIGHTS.npc).toBe(3.0);
    expect(TARGET_HEIGHTS.prop).toBe(1.5);
    expect(TARGET_HEIGHTS.item).toBe(0.7);
  });

  test("scales meshes and flushes feet/base to floor y = 0", () => {
    // Model with arbitrary source dimensions and offset: y from -2 to +4 (height 6)
    const geom = new THREE.BoxGeometry(2, 6, 2);
    geom.translate(0, 1, 0); // min.y = -2, max.y = 4
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());

    for (const [kind, targetHeight] of Object.entries(TARGET_HEIGHTS)) {
      const cloned = mesh.clone();
      const box = new THREE.Box3().setFromObject(cloned);
      const size = new THREE.Vector3();
      box.getSize(size);

      expect(size.y).toBe(6.0);
      const scale = targetHeight / size.y;
      cloned.scale.setScalar(scale);
      cloned.position.y = -box.min.y * scale;

      // Compute world bounding box after scaling and repositioning
      cloned.updateMatrixWorld(true);
      const finalBox = new THREE.Box3().setFromObject(cloned);
      const finalSize = new THREE.Vector3();
      finalBox.getSize(finalSize);

      // Height should match targetHeight
      expect(Math.abs(finalSize.y - targetHeight)).toBeLessThan(1e-5);
      // Base should be flush on floor y = 0
      expect(Math.abs(finalBox.min.y)).toBeLessThan(1e-5);
    }
  });
});
