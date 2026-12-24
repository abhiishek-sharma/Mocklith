---
title: Going further
level: intermediate
---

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

### Key points

- The loop runs once per screen refresh, and some screens refresh twice as often.

### Questions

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

### Key points

- A color picture is stored as sRGB and must be converted before light is calculated.

### Questions

Question: Why do you set the sRGB color space on a color texture but not on a normal map?
Answer: A color picture is stored as sRGB and must be converted before light is calculated. A normal map holds directions as plain numbers, so converting them would give wrong shading.
