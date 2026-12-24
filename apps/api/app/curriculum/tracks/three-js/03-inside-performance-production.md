---
title: Inside the renderer, performance and production
level: advanced
---

## How a frame is drawn, and your first shader
The graphics card, called the **GPU**, is good at one thing: running the same small program for thousands of points or pixels at once. You need this picture to write effects or repair a slow scene.

### The steps of a frame

1. Three.js walks through the scene, updates world matrices and skips objects outside the view.
2. It sorts: solid objects from near to far, transparent ones from far to near.
3. For each object, it sets the program, its values and the buffers, and gives the command to draw. This is a **draw call**. All of this runs on the CPU.
4. The GPU runs the **vertex shader** once per corner. It calculates where the corner lies on the screen.
5. **Rasterization** finds the pixels that each triangle covers.
6. The **fragment shader** runs for each of these pixels and calculates the color.
7. The **depth test** compares the distance with the one stored for this pixel. Only the nearest surface stays.

A **shader** is a program for the GPU. In WebGL it is written in **GLSL**, a language similar to C.

### Rasterization in ten lines

The following program does steps 5 and 7 with letters instead of pixels.

```javascript
const side = (a, b, p) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

function draw(triangles, width, height) {
  const color = Array.from({ length: height }, () => Array(width).fill("."));
  const depth = Array.from({ length: height }, () => Array(width).fill(Infinity));
  for (const { points: [a, b, c], letter, z } of triangles) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        const inside =
          side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0;
        if (!inside || z >= depth[y][x]) continue;
        depth[y][x] = z;
        color[y][x] = letter;
      }
    }
  }
  return color.map((row) => row.join("")).join("\n");
}

const p = (x, y) => ({ x, y });
console.log(draw([
  { letter: "A", z: 1, points: [p(0, 0), p(8, 0), p(0, 6)] },
  { letter: "B", z: 2, points: [p(2, 0), p(12, 0), p(12, 6)] },
], 12, 6));
```

Output:
```text
AAAAAAABBBBB
AAAAAABBBBBB
AAAAA.BBBBBB
AAA.....BBBB
AA.......BBB
A..........B
```

`side` tells on which side of an edge a point lies. A pixel whose center is on the inner side of all three edges belongs to the triangle. The list `depth` is the **depth buffer**. B is drawn second, but it does not cover A, because A is nearer. So the order does not matter for solid objects. For transparent ones it does, because each layer is mixed with what is behind it. This is why glass objects can look wrong when they cross.

If two surfaces have almost the same distance, the rounding of the depth buffer decides, and they flicker. This is **z-fighting**. Move them apart, or make the range between near and far smaller. Raising near from 0.01 to 0.1 helps far more than lowering far.

### A shader of your own

```javascript
const material = new THREE.ShaderMaterial({
  uniforms: {
    time: { value: 0 },
    low: { value: new THREE.Color('#0b4f6c') },
    high: { value: new THREE.Color('#9be7ff') },
  },
  vertexShader: `
    uniform float time;
    varying float height;

    void main() {
      vec3 place = position;
      place.z += sin(place.x * 2.0 + time) * 0.2;
      place.z += sin(place.y * 3.0 + time * 1.3) * 0.1;
      height = place.z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 low;
    uniform vec3 high;
    varying float height;

    void main() {
      float mixing = smoothstep(-0.3, 0.3, height);
      gl_FragColor = vec4(mix(low, high, mixing), 1.0);
      #include <colorspace_fragment>
    }
  `,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 10, 128, 128), material);
water.rotation.x = -Math.PI / 2;
```

In the loop, set `material.uniforms.time.value = seconds`.

- An **attribute** has one value per corner. `position` comes from the geometry.
- A **uniform** has one value for the whole draw call. You set it from JavaScript.
- A **varying** goes from the vertex to the fragment shader. Between the corners, the GPU blends the values.
- `gl_Position` is the place on the screen, before the division by its fourth number. The line multiplies the point by the matrices from the lesson on groups.
- The `#include` line converts the linear color for the screen.

Numbers need a decimal point: `2.0` and not `2`. Three.js declares `position`, `uv`, `normal` and the matrices for you.

`smoothstep` gives a soft step from 0 to 1, and `mix` blends two values. The plane needs enough parts, here 128 by 128, because only corners can move. JavaScript sends one number per frame and not 16,000 points.

A `ShaderMaterial` has no light. To change only a detail of the standard material, insert lines into its program with `material.onBeforeCompile`. This depends on inner names of Three.js, which can change.

### WebGPU and node materials

**WebGPU** is the newer interface to the graphics card, with less overhead and general calculations on the GPU, called compute shaders. Three.js supports it with `WebGPURenderer` from `'three/webgpu'`, which falls back to WebGL 2 where WebGPU is missing. Instead of GLSL, you describe effects with **TSL**, a set of JavaScript functions that Three.js turns into the right shader language. For a new one, check that your addons support the newer renderer.

### Exercise

Change the fragment shader so that every place above a height of 0.2 becomes white foam, with a soft edge.

### Solution

```glsl
void main() {
  float mixing = smoothstep(-0.3, 0.3, height);
  vec3 color = mix(low, high, mixing);
  float foam = smoothstep(0.18, 0.24, height);
  gl_FragColor = vec4(mix(color, vec3(1.0), foam), 1.0);
  #include <colorspace_fragment>
}
```

A plain `if (height > 0.2)` would give a hard, jagged edge. `smoothstep` with two close limits makes it soft.

### Key points

- The CPU prepares draw calls. The GPU runs the vertex shader per corner and the fragment shader per pixel.
- The depth buffer keeps the nearest solid surface. Transparent objects must be sorted.
- Uniforms are equal for a whole draw call, attributes belong to corners, and varyings are blended between corners.
- Moving points in a shader is much cheaper than changing buffers in JavaScript.

### Questions

Question: What is the difference between a vertex shader and a fragment shader?
Answer: The vertex shader runs once per corner point and calculates its position on the screen. The fragment shader runs for each pixel that a triangle covers and calculates its color. Values pass from the first to the second and are blended across the triangle.

Question: What is z-fighting and how do you remove it?
Answer: Two surfaces lie so close together that the precision of the depth buffer cannot tell which is in front, so they flicker. Separate them a little, use polygon offset, or reduce the range between near and far, above all by a larger near value.

Question: Why do transparent objects sometimes look wrong?
Answer: They are blended with what has already been drawn, so they must be drawn from back to front. Three.js sorts whole objects by distance, not single triangles. Objects that cross or enclose each other can therefore appear in the wrong order.

Question: How do uniform, attribute and varying differ?
Answer: A uniform is set from JavaScript and is the same for the whole draw call. An attribute comes from the geometry and has a value per vertex. A varying is written in the vertex shader and arrives, blended between the corners, in the fragment shader.

## Performance: finding and removing the slow part
At 60 pictures per second you have 16.7 milliseconds per frame. The work is split between the CPU, which prepares, and the GPU, which draws. The slower one decides. Before you change anything, find out which one it is.

### Measure

```javascript
renderer.info.autoReset = true;

function report() {
  const { calls, triangles } = renderer.info.render;
  const { geometries, textures } = renderer.info.memory;
  console.table({ calls, triangles, geometries, textures });
}
```

- Set the pixel ratio to 0.5 for a test. If it gets much faster, the GPU is busy with pixels.
- If nothing changes, record a profile in the performance tab of the browser. Long scripts in each frame point to the CPU.
- Test on the device of your users. A desktop card hides every mistake. Phones also slow down when they get warm, so measure for several minutes.

### Too many draw calls

Each mesh with its own material costs at least one draw call, and one more for each light with shadows. A few hundred are fine. Several thousand are often too much, no matter how few triangles each has.

| Situation | Remedy |
|---|---|
| many copies of one shape | `InstancedMesh` |
| many different still shapes, one material | `mergeGeometries` |
| different shapes that move, one material | `BatchedMesh` |
| many materials that differ only in the picture | one picture with all parts, a **texture atlas** |

```javascript
const count = 5000;
const trees = new THREE.InstancedMesh(treeGeometry, treeMaterial, count);
const helper = new THREE.Object3D();
const tint = new THREE.Color();

for (let i = 0; i < count; i++) {
  helper.position.set((i % 100) * 3, 0, Math.floor(i / 100) * 3);
  helper.rotation.y = i;
  helper.updateMatrix();
  trees.setMatrixAt(i, helper.matrix);
  trees.setColorAt(i, tint.setHSL(0.3, 0.5, 0.3 + (i % 5) * 0.05));
}
scene.add(trees);
```

One call draws 5,000 trees. Each has its own matrix and color. After a later change, set `trees.instanceMatrix.needsUpdate = true`, and call `computeBoundingSphere()` if the trees have moved. In a ray hit, `instanceId` says which copy was met.

There is a cost. Objects outside the view are normally skipped, which is **frustum culling**. An instanced or merged mesh is one object. If one tree is visible, all 5,000 go through the vertex shader. Split a large forest into areas.

### Too many triangles

Distant objects do not need detail. `THREE.LOD`, for level of detail, holds several versions.

```javascript
const lod = new THREE.LOD();
lod.addLevel(detailedTree, 0);
lod.addLevel(simpleTree, 20);
lod.addLevel(flatPicture, 80);
scene.add(lod);
```

The numbers are distances. The renderer picks the level for each frame.

### Too many pixels

The fragment shader runs for each covered pixel, and again for each layer over it. This is called **overdraw**. Smoke made of 50 large transparent squares calculates each pixel 50 times.

- Limit the pixel ratio, and lower it on slow devices.
- Make fewer and smaller transparent surfaces.
- Prefer simpler materials. `MeshPhysicalMaterial` with `transmission`, which looks like glass, draws the scene behind it again.
- Use few lights, and small shadow maps. If nothing moves, set `renderer.shadowMap.autoUpdate = false` and draw the shadow once.
- For still scenes, calculate light and shadow in the 3D program and save them as a texture. This is **baking**. It looks best and costs least.

### Effects after drawing

Glow, depth of field and similar effects work on the finished picture. `EffectComposer` runs a chain of passes.

```javascript
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from
  'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.5, 0.9));
composer.addPass(new OutputPass());
// in the loop: composer.render() in place of renderer.render(...)
```

`OutputPass` belongs at the end. It does the tone mapping and the conversion to sRGB. Each pass touches every pixel at least once, so use few of them. Call `composer.setSize` when the size changes.

### Work in JavaScript

- Do not create vectors, arrays or functions in the loop. The garbage collector causes short stops.
- Set `matrixAutoUpdate = false` on still objects, and call `updateMatrix()` once.
- Move heavy calculations to a web worker or a shader.
- The first time a material is seen, its program is compiled, and the picture stands still for a moment. `await renderer.compileAsync(scene, camera)` does this during loading.

### Exercise

A city has 3,000 buildings of 12 different types, 3,000 lamps and one sun with shadows. It runs at 20 frames per second with 9,000 draw calls. Make a plan and estimate the new number of calls.

### Solution

Each building and lamp costs a call for the picture, and those that cast shadows cost one more. Use an `InstancedMesh` per type: 12 for buildings and 1 for lamps. Split the city into 9 areas for culling. That gives at most 13 times 9, so 117 calls, and about the same again for the shadow, together fewer than 250. The lamps need no real light. Give them a material with `emissive` and bake or paint the light on the street. Only nearby buildings need to cast shadows. Then measure again. If it is still slow, the limit is now the number of triangles or pixels.

### Key points

- Find out first whether the CPU or the GPU is the limit. A lower pixel ratio is a quick test.
- Instancing and merging lower the number of draw calls.
- Pixels cost most on phones: pixel ratio, transparent layers, shadows and effects.
- Bake light for still scenes, and compile materials before the user sees them.

### Questions

Question: A forest of 5,000 simple trees is slow, although each has few triangles. Why does instancing help?
Answer: As separate meshes they need 5,000 draw calls, and the CPU must prepare each. With an InstancedMesh, one call draws all copies, each with its own matrix. The CPU work almost disappears, and the GPU handles the few triangles easily.

Question: How do you find out if a scene is limited by the CPU or the GPU?
Answer: Lower the pixel ratio strongly. If the frame rate rises, the GPU spends its time on pixels. If it stays the same, look at a profile of the scripts and at the number of draw calls and triangles in renderer.info.

Question: What is the disadvantage of merging all still objects into one mesh?
Answer: It is then drawn as a whole as soon as a part is visible, so objects outside the view are no longer skipped. The parts also cannot be moved or hidden easily. Merge by area to keep a balance.

Question: The scene stops for half a second when a new object first appears. Why?
Answer: Its shader program is compiled and its textures are sent to the graphics card at the first drawing. Compile earlier with compileAsync, upload textures with initTexture, and show a loading screen during this work.

## Memory, frameworks and shipping
A demo runs for a minute. A product lives inside a larger page, is opened and closed many times, and runs on devices that you have never seen.

### Memory on the graphics card

JavaScript removes objects that nobody uses. But buffers, textures and programs on the graphics card are not JavaScript objects. If you take a mesh out of the scene, they stay, because Three.js cannot know if you will need them again. You must call `dispose()`.

```javascript
export function disposeTree(root) {
  root.traverse((object) => {
    object.geometry?.dispose();
    for (const material of [object.material ?? []].flat()) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
  root.removeFromParent();
}
```

Dispose only what nobody else uses. If two products share a texture, disposing it makes the other one upload it again. For shared things, a small cache that counts its users is cleaner. Render targets, controls and passes have `dispose()` too.

To test, open and close your 3D view ten times and look at `renderer.info.memory`. The numbers must return to the start.

### Closing a view completely

```javascript
export function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const scene = new THREE.Scene();
  const observer = new ResizeObserver(resize);
  // ... camera, controls, loop

  function destroy() {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    controls.dispose();
    disposeTree(scene);
    renderer.dispose();
    renderer.domElement.remove();
  }
  return { show, destroy };
}
```

A browser allows only a limited number of WebGL contexts, often about 16. Then it ends the oldest one. If a page shows many small 3D pictures, use one renderer and draw into parts of one canvas, or draw each once and keep the picture.

The system can take the context away at any time, for example when a phone needs memory. Listen for it:

```javascript
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  showMessage('The 3D view was paused.');
});
canvas.addEventListener('webglcontextrestored', () => hideMessage());
```

### Three.js in React, Vue and Svelte

The interface framework should own the page, and Three.js the canvas. The clean border is a function such as `createViewer(container)`. The component calls it when it appears, passes changes to methods, and calls `destroy` when it goes away. Do not put meshes into reactive state. The framework would watch thousands of fields and slow down every frame.

For React there is **React Three Fiber**, which lets you write the scene as JSX. `<mesh position={[0, 1, 0]}>` creates a mesh, and it disposes objects that are removed. Its hook `useFrame` runs code in each frame. Change objects there directly through a ref and never set React state per frame, because this would render the component 60 times per second.

### What if 3D does not work?

- Some devices have no WebGL, or it is turned off. The constructor of the renderer then throws. Catch this and show pictures.
- The canvas is empty for a screen reader. Describe the content in text, and offer every important action as a normal button outside of it.
- Respect `prefers-reduced-motion`: no camera flights, no spinning.
- The user must be able to scroll past the canvas on a phone. A full-screen canvas that catches every touch is a trap.

### Testing

You cannot test "looks good" in a unit test, but you can test most of the rest.

1. Keep calculations, such as placing, snapping and prices, in functions without Three.js.
2. Classes such as `Vector3`, `Box3`, `Raycaster` and `Object3D` work in Node.js without a canvas. So you can test that a click on a certain place finds the chair.
3. For the picture, take a screenshot in a real browser with a fixed camera, time and size, and compare it with an approved one. Allow small differences, because graphics cards round differently.

```javascript
import { expect, test } from 'vitest';
import * as THREE from 'three';

test('a ray from above hits the table', () => {
  const table = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1));
  table.updateMatrixWorld();
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0.5, 5, 0),
    new THREE.Vector3(0, -1, 0)
  );
  expect(ray.intersectObject(table)[0].distance).toBeCloseTo(4.5);
});
```

### Delivery

- Load the 3D part with a dynamic `import()` when it is needed. The library is large for a page that most visitors only read.
- Show a normal picture first and exchange it when the scene is ready.
- Serve models and textures with a long cache time and a hash in the name.
- Files from another domain need the right CORS headers. Without them, the browser does not let WebGL use a picture.

### Exercise

In a shop, each visit to a product page makes the browser slower. After about 15 products, the 3D view turns black. Name two causes and the correction.

### Solution

First, models and textures of old products are not disposed, so the graphics memory fills up. Second, each page creates a new renderer and never ends the old one. After about 16 contexts, the browser drops the oldest, and one of the views turns black. Call `destroy()` when the page changes, or keep a single viewer for the whole shop that only exchanges the model. Check with `renderer.info.memory` that the numbers do not grow.

### Key points

- Removing a mesh does not free the graphics card. Call `dispose` on geometry, material and textures.
- When a view closes, stop the loop, remove listeners and dispose the renderer.
- Keep Three.js objects out of reactive state, and hide the scene behind a small set of functions.
- Offer pictures and normal buttons for people and devices that cannot use the 3D view.

### Questions

Question: You removed a model from the scene, but graphics memory did not go down. What did you forget?
Answer: Removing it only takes it out of the scene. Its geometry, materials and textures stay on the graphics card until dispose is called on each. Things that other objects still use must not be disposed.

Question: Why should meshes not be stored in React state or in deeply reactive objects?
Answer: The framework would compare or watch objects with thousands of fields that change in each frame. That is slow and can break Three.js. Keep them in a ref or a plain variable and change them directly in the loop.

Question: What happens if a page creates a new WebGLRenderer on every visit?
Answer: Each one takes a graphics context, and browsers allow only a limited number. When the limit is reached, the oldest is dropped and its canvas goes blank. Reuse one renderer or dispose it when the view closes.

Question: How do you make a 3D product view accessible?
Answer: Describe the product in text and pictures outside the canvas, offer choices such as color as normal buttons that also control the scene, respect the reduced motion setting and do not block scrolling. The canvas is then an extra, not the only way.
