---
title: Interview preparation
level: advanced
---

## The core ideas in short questions
Interviews for 3D work on the web mix three topics: how pictures are made, the math, and the experience of making scenes fast. This lesson gathers the short questions. Try to answer each before you read the text.

### Explain the way of a point

"What happens between a corner in a model and a pixel on the screen?" This is the classic question. A complete answer has these steps:

1. The corner is stored in local space.
2. The world matrix, a product of the matrices of all parents, places it in the scene.
3. The view matrix, the inverse of the camera's world matrix, expresses it from the camera's position.
4. The projection matrix prepares perspective. The result has four numbers. The GPU divides by the fourth, so far things get smaller.
5. The result, from -1 to 1, is scaled to pixels.
6. Rasterization finds the covered pixels, the fragment shader colors them, and the depth test keeps the nearest.

In a shader the first four steps are one line: `projectionMatrix * modelViewMatrix * vec4(position, 1.0)`.

### Small numbers worth knowing

| Fact | Value |
|---|---|
| time per frame at 60 and at 120 pictures per second | 16.7 and 8.3 milliseconds |
| triangles in a box | 12 |
| corner points stored for a box with hard edges | 24 |
| memory of a 1024 by 1024 texture with mipmaps | about 5 megabytes |
| extra scene drawings for a directional light with shadows | 1 |
| the same for a point light | 6 |
| pixels at pixel ratio 3 compared with 1 | 9 times |

### Choosing between libraries

| Tool | Strong at | Think twice when |
|---|---|---|
| plain WebGL or WebGPU | full control, smallest code for one effect | you need scenes, models or lights |
| Three.js | flexible 3D for websites, many examples | you want a ready game editor |
| React Three Fiber | Three.js inside a React app | the project does not use React |
| Babylon.js | games, with physics hooks and tools built in | you need only a small view |
| Unity for the web | games made in an editor, also for other platforms | the download must be small |
| a video or a row of pictures | a fixed show without choices | the user must change the content |

The last row is worth saying. If the user only watches, a rendered video is cheaper, looks better and works everywhere.

### Vectors by hand

Be ready for a small task on paper. For example: "A camera is at (0, 2, 4) and looks at the origin. A lamp is at (0, 6, 4). Is the lamp in front of the camera?"

The view direction is target minus camera: (0, -2, -4). The way to the lamp is (0, 4, 0). The dot product is 0 * 0 + (-2) * 4 + (-4) * 0 = -8. It is negative, so the lamp is behind the plane of the camera. You do not need to normalize, because only the sign matters.

Another favorite: "How do you reflect a direction at a wall?" For the direction d and the unit normal n, the result is `d - 2 * dot(d, n) * n`. A ball that flies with (1, -1, 0) to a floor with the normal (0, 1, 0) has the dot product -1. So the result is (1, -1, 0) + 2 * (0, 1, 0) = (1, 1, 0). `Vector3.reflect` does the same.

```javascript
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const reflect = (d, n) => d.map((value, i) => value - 2 * dot(d, n) * n[i]);

console.log(reflect([1, -1, 0], [0, 1, 0]));
console.log(dot([0, -2, -4], [0, 4, 0]));
```

Output:
```text
[ 1, 1, 0 ]
-8
```

### Traps in everyday code

- `mesh.position = new THREE.Vector3(1, 2, 3)` fails, because `position` cannot be replaced. Use `mesh.position.set(1, 2, 3)` or `copy`.
- `camera.fov = 40` alone does nothing visible. Call `updateProjectionMatrix()`.
- `const a = mesh.position; mesh.position.x += 1;` changes `a` too, because it is the same object. Use `clone()` to keep the old value.
- `object.lookAt(x)` in a moved parent works with world coordinates for the target.
- A new material property that changes the program, such as adding a `map` for the first time, needs `material.needsUpdate = true`.
- Two objects at the same height flicker. That is z-fighting, not a driver fault.

### Exercise

A triangle has the corners A (0, 0, 0), B (1, 0, 0) and C (0, 0, 1). Calculate its normal with the order A, B, C. Does it face up or down? What do you do to turn it?

### Solution

The sides are AB = (1, 0, 0) and AC = (0, 0, 1). The cross product AB x AC is (0 * 1 - 0 * 0, 0 * 0 - 1 * 1, 1 * 0 - 0 * 0) = (0, -1, 0). It faces down, so it cannot be seen from above. Use the order A, C, B, which gives (0, 1, 0).

### Key points

- Be able to tell the way from local space to the pixel without notes.
- The sign of a dot product answers "in front or behind".
- Know the cost of draw calls, shadows, textures and pixels in rough numbers.
- `position`, `rotation` and `quaternion` are changed in place, never replaced.

### Questions

Question: Describe how a vertex gets from the model to the screen.
Answer: Its local position is multiplied by the world matrix, then by the view matrix of the camera and then by the projection matrix. The GPU divides by the fourth component, which gives perspective, and scales to pixels. Then the triangle is rasterized and shaded per pixel, and the depth test keeps the nearest surface.

Question: How do you find out if an object is behind the camera?
Answer: Take the vector from the camera to the object and the direction in which the camera looks, and calculate the dot product. A negative result means it is behind. The vectors need no normalizing, because only the sign counts.

Question: When would you not use real-time 3D on a website?
Answer: When the user cannot change anything, a video or pictures load faster, look the same everywhere and need no fallback. Real-time 3D pays off when people turn, configure or explore something, or when the content depends on live data.

Question: Why does mesh.position = newVector not work?
Answer: position is a fixed property of the object. Three.js connects some of these vectors and rotations with internal updates, so they must be changed in place. Use set or copy.

Question: What does the fourth component of a vertex position do?
Answer: It is 1 for points, so that the matrix can move them, and 0 for directions, which must not be moved. After the projection it holds the depth, and dividing by it makes distant things smaller.

## Scenarios and practical tasks
In longer talks, the interviewer describes a situation and watches how you think. Good answers follow one order: ask, measure, change one thing, measure again.

### "Our product page takes 12 seconds to show the 3D model"

Look at the network first. Which files, how large, one after another or together? A typical result: a model of 60 megabytes with textures of 4096 pixels, loaded after the library, which is loaded after the page.

- Reduce the model: fewer triangles, compressed shapes, textures of 1024 pixels in a modern format. This often saves more than 90 percent.
- Show a picture of the product at once, from the same angle as the 3D view, and exchange it when the model is ready.
- Start loading the library when the user moves toward the button, not after the click.
- Compile materials before the exchange, so that the first movement is smooth.

Name a limit for the future: a file budget that the build checks. Otherwise the next product brings the problem back.

### "It runs well on my computer, and at 15 pictures per second on a phone"

Phones have many pixels and a small budget for heat. Set the pixel ratio to 1 as a test. If it becomes fast, pixels are the limit: lower the ratio, remove post-processing, use simpler materials, reduce transparent layers. If not, look at draw calls and triangles. Then add quality levels. Start in the middle and measure the average frame time over two seconds. Go down if it is too slow, and avoid jumping up and down all the time.

```javascript
export function nextQuality(level, averageMs) {
  if (averageMs > 22 && level > 0) return level - 1;
  if (averageMs < 9 && level < 2) return level + 1;
  return level;
}

console.log(nextQuality(1, 30), nextQuality(1, 16), nextQuality(1, 8));
```

Output:
```text
0 1 2
```

The gap between 9 and 22 is on purpose. A single limit would switch back and forth around that value. Note that with a 60 Hz screen, the time between frames never falls below about 16 milliseconds, so to go up you must measure the work itself and not the interval.

### "Design a car configurator"

Ask: how many cars, which options, which devices, do colors have to be exact, is there a price? Then structure the answer.

1. **Data.** A configuration is plain data: model, paint, wheels, interior. A server knows which combinations are allowed and what they cost.
2. **Models.** The car is split into parts with stable names. Wheels are loaded only when they are chosen, and kept in a cache.
3. **Look.** An environment map, `MeshPhysicalMaterial` with a clear coat for paint, and baked shadow under the car. Test the colors with the design team, with the tone mapping that is really used.
4. **Page.** Options are normal form elements. The address holds the configuration, so that it can be shared.
5. **Limits.** One renderer, drawing on demand, disposal of old parts, pictures for devices without WebGL.

### "Show 100,000 points of data on a globe"

One mesh per point is impossible. Use `Points` with one buffer, or an `InstancedMesh` with a simple shape. Convert latitude and longitude once:

```javascript
export function onGlobe(latitude, longitude, radius) {
  const phi = ((90 - latitude) * Math.PI) / 180;
  const theta = ((longitude + 180) * Math.PI) / 180;
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

const show = (v) => v.map((n) => (Math.round(n * 100) / 100 || 0)).join(" ");
console.log(show(onGlobe(90, 0, 1)));
console.log(show(onGlobe(0, 0, 1)));
console.log(show(onGlobe(0, 90, 1)));
```

Output:
```text
0 1 0
1 0 0
0 0 -1
```

The north pole is at the top, and longitude 0 lies on positive x, which fits a normal world map on `SphereGeometry`. For the hover text, a ray against 100,000 points in each frame is heavy. Take the point on the globe that the ray hits, and look up the neighbors in a grid of latitude and longitude. For filters by time, put the time into an attribute and compare it with a uniform in the shader. Then a slider changes a single number.

### "Memory grows with every visit"

Open and close the view ten times, and watch `renderer.info.memory` and the JavaScript heap. If the first grows, `dispose` is missing. If the second grows, something still points to old scenes: a listener on the window, a timer, a cache. If the page goes black after a while, look for several renderers.

### A review task

What do you say to this loop?

```javascript
function animate() {
  requestAnimationFrame(animate);
  const target = new THREE.Vector3(mouse.x, mouse.y, 0);
  ball.position.lerp(target, 0.1);
  scene.children.forEach((c) => (c.material.color = new THREE.Color('red')));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.render(scene, camera);
}
```

It makes new objects in each frame, the speed of `lerp` depends on the frame rate, it fails for children without a material, such as lights and groups, and it sets the size of the canvas every time, which is expensive. Move the size to a resize observer, reuse one vector, use a factor based on time, and change colors only when they change.

### Exercise

You have 45 minutes and an empty project: "Show a cube that changes its color when clicked and turns smoothly to the side that was clicked." Give your order of work, and name the function for the turning part.

### Solution

First the scene with camera, light and loop. Then picking, with the pointer relative to the canvas, and the color change. Then the turn: the hit has `face.normal` in local space. The goal is the rotation that brings this normal to the camera direction: `new THREE.Quaternion().setFromUnitVectors(normal, toCamera)`, where `toCamera` is the unit vector from the cube to the camera. In the loop, call `cube.quaternion.rotateTowards(goal, speed * delta)`. With the rest of the time, handle resizing, ignore clicks after a drag, and speak about disposal and tests.

### Key points

- Ask, measure, change one thing, measure again.
- For slow loading, reduce the files. On phones, reduce the pixels.
- Large data goes into one buffer, and filters go into the shader.
- Show in every design how state, view, limits and fallback are separated.

### Questions

Question: A 3D page is fast on a desktop but slow on phones. What do you try first?
Answer: I set the pixel ratio to 1 to test if pixels are the limit. If so, I limit the ratio, simplify materials, remove effects and overdraw. If not, I look at draw calls and triangles. Then I add quality levels that react to the measured frame time.

Question: How do you display 100,000 data points smoothly?
Answer: I put them into one Points object or an InstancedMesh, so they need one draw call. Values for color, size and time go into attributes, and filters are uniforms in the shader. For picking I use a spatial grid or tree instead of testing each point.

Question: How do you react when the first load of a 3D model takes too long?
Answer: I look at the size and order of the files. Usually the model needs fewer triangles, compression and smaller textures. Meanwhile the page shows a picture from the same angle. Then I set a size budget, so that the problem does not return.

Question: Which color problem is typical in a product configurator?
Answer: The color on the screen differs from the real product. Causes are a missing sRGB setting on textures, tone mapping that shifts colors, and colored light from the environment. I check each step against a reference and choose tone mapping and light together with the design team.
