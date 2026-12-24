---
title: In depth
level: advanced
---

## Draw calls and instancing
Before each mesh is drawn, the CPU has to prepare a draw call. A few thousand separate meshes can slow the page down even if each has few triangles. The number of calls often matters more than the number of triangles. `renderer.info.render.calls` shows it. For many copies of one shape, such as trees, use `InstancedMesh`. It draws all copies with one call, and each copy has its own matrix and, if you want, its own color.

For static parts that share a material, merge the geometries into one. Both ways have a cost. Hidden objects are normally skipped when they are outside the view, but a merged or instanced mesh is treated as one object. If any part is visible, all of it is processed. So split a large world into regions. If the page is slow but calls are few, look at the pixels: high pixel ratio, transparent layers and heavy post-processing.

```javascript
const count = 5000;
const trees = new THREE.InstancedMesh(treeGeometry, treeMaterial, count);
const helper = new THREE.Object3D();

for (let i = 0; i < count; i++) {
  helper.position.set((i % 100) * 3, 0, Math.floor(i / 100) * 3);
  helper.rotation.y = i;
  helper.updateMatrix();
  trees.setMatrixAt(i, helper.matrix);
}

trees.instanceMatrix.needsUpdate = true;
scene.add(trees);
```

### Key points

- As separate meshes, they need 5,000 draw calls, and the CPU must prepare each one.

### Questions

Question: A forest of 5,000 simple trees is slow, although each has few triangles. Why does instancing help?
Answer: As separate meshes, they need 5,000 draw calls, and the CPU must prepare each one. An InstancedMesh draws all copies with one call, so the CPU has much less to do.

## Freeing memory on the graphics card
JavaScript frees unused objects by itself, but the buffers and textures on the graphics card are not freed when you remove a mesh from the scene. Three.js cannot know if you will use them again. You must call `dispose()` on the geometry, the material, its textures and any render targets. In a single-page app, forgetting this means that each visit to the 3D page uses more memory, until the browser drops the graphics context.

Dispose only what nobody else uses. If two meshes share a texture, disposing it too early causes it to be uploaded again. When a component is removed, also stop the animation loop, remove event listeners and dispose the renderer and controls. Browsers allow only a limited number of graphics contexts, so reuse one renderer where you can. Watch `renderer.info.memory` while you open and close the page. The numbers should return to the start.

```javascript
export function disposeModel(root) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    const materials = [object.material].flat();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
  root.removeFromParent();
}
```

### Key points

- Removing it only takes it out of the scene.

### Questions

Question: You removed a model from the scene, but graphics memory did not go down. What did you forget?
Answer: Removing it only takes it out of the scene. Its geometry, materials and textures stay on the graphics card until you call dispose on each of them, if nothing else still uses them.
