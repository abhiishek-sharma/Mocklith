---
title: Three.js
group: frameworks
summary: Show 3D scenes in the browser with meshes, lights, models and good performance.
aliases: ThreeJS, Three JS, WebGL
---

# Basic

## Scene, camera and renderer
Three.js draws 3D graphics in a web page. Three parts are always needed. The scene holds all objects. The camera says from where you look. The renderer draws what the camera sees on a canvas element. A `PerspectiveCamera` makes far things smaller, like an eye. Its first value is the vertical view angle, the second is the width divided by the height, and the last two are the nearest and farthest visible distance. If you see only an empty picture, check a few usual causes. The camera may stand inside the object, because both start at the center. The object may be outside the near and far limits. Or you never called `render`.

```javascript
import * as THREE from 'three';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.z = 5;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const box = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0x3366ff }),
);
scene.add(box);
renderer.render(scene, camera);
```

Question: You added a cube to the scene, but you see nothing. Name two likely reasons.
Answer: The camera may be inside the cube, because both start at the center. The cube may also be outside the near and far limits, or render was never called.

## Meshes, materials and light
A visible object is usually a `Mesh`: a geometry, which is the shape, with a material, which is the surface. Several meshes can share one geometry and one material, which saves memory. The material decides how light acts. `MeshBasicMaterial` ignores light and always shows its color. `MeshStandardMaterial` reacts to light like a real surface, with values for roughness and metalness. Without any light it is black. An ambient light brightens everything evenly, and a directional light works like the sun. For metal, a light is not enough. It also needs something to reflect, so set an environment map. Turn on shadows only where needed, because the scene is drawn again for each light that casts them.

```javascript
const geometry = new THREE.SphereGeometry(1, 32, 16);
const material = new THREE.MeshStandardMaterial({
  color: 0xcc5533,
  roughness: 0.4,
  metalness: 0,
});

for (let i = 0; i < 3; i++) {
  const ball = new THREE.Mesh(geometry, material);
  ball.position.x = (i - 1) * 2.5;
  scene.add(ball);
}

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(4, 6, 5);
scene.add(sun, new THREE.AmbientLight(0xffffff, 0.5));
```

Question: You change a mesh from MeshBasicMaterial to MeshStandardMaterial and it turns black. Why?
Answer: The basic material ignores light, but the standard material shows only the light it receives. The scene has no light yet, so add a light or an environment map.

# Intermediate

## The render loop, time and resizing
For motion, you draw the scene again for each frame. `renderer.setAnimationLoop` calls your function in step with the display and gives it the time. Screens run at different rates, such as 60 or 120 times per second. If you add a fixed angle per frame, the object turns twice as fast on the second one. So base movement on the time that has passed. Limit very long steps, because a tab in the background is paused and returns with a big jump.

When the page size changes, update the renderer size and the camera's aspect ratio, then call `updateProjectionMatrix()`, or the picture is stretched. Phones have many pixels per point, so limit the pixel ratio to about 2. If nothing moves, draw only after a change to save battery.

```javascript
let last = 0;

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setAnimationLoop((now) => {
  const seconds = Math.min((now - last) / 1000, 0.1);
  last = now;
  box.rotation.y += seconds * Math.PI * 0.5;
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
```

Question: Why does an object turn twice as fast on some screens, and how do you prevent it?
Answer: The loop runs once per screen refresh, and some screens refresh twice as often. Multiply the speed by the time since the last frame, so the movement per second is always the same.

## Loading models and textures
Models from tools such as Blender are best loaded as glTF, often in one binary `.glb` file. It contains meshes, materials and animations, and it is made for fast loading on the web. Loading is asynchronous, so the model is not there right after the call. If a model does not appear, its scale may be wrong. Measure it with `Box3` and move the camera to fit.

Colors need care. Pictures that show color are stored as sRGB, while light is calculated in linear values. For a color texture that you load yourself, set `colorSpace` to `THREE.SRGBColorSpace`, or it looks washed out. Do not set it for normal or roughness maps, because they hold numbers and not colors. The glTF loader does this for you. Large textures use far more memory on the graphics card than their file size suggests, so make them smaller or use the KTX2 format.

```javascript
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const gltf = await loader.loadAsync('/models/chair.glb');
scene.add(gltf.scene);

const bounds = new THREE.Box3().setFromObject(gltf.scene);
const size = bounds.getSize(new THREE.Vector3()).length();
const center = bounds.getCenter(new THREE.Vector3());
camera.position.copy(center).add(new THREE.Vector3(0, size * 0.4, size * 1.5));
camera.lookAt(center);

const wood = await new THREE.TextureLoader().loadAsync('/textures/wood.jpg');
wood.colorSpace = THREE.SRGBColorSpace;
```

Question: Why do you set the sRGB color space on a color texture but not on a normal map?
Answer: A color picture is stored as sRGB and must be converted before light is calculated. A normal map holds directions as plain numbers, so converting them would give wrong shading.

# Advanced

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

Question: You removed a model from the scene, but graphics memory did not go down. What did you forget?
Answer: Removing it only takes it out of the scene. Its geometry, materials and textures stay on the graphics card until you call dispose on each of them, if nothing else still uses them.
