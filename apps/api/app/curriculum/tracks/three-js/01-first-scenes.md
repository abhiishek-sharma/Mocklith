---
title: Your first scenes
level: basic
---

## Scene, camera and renderer
The browser can draw 3D pictures with the graphics card. The interface for this is called **WebGL**, and it works at a very low level. To show one cube with plain WebGL, you write over a hundred lines about buffers and small programs for the card. **Three.js** is a JavaScript library that does this work. You speak about objects, lights and cameras, and it speaks to the graphics card.

### Setup

You need Node.js for the tools. Vite serves the files while you work and builds them for release.

```bash
npm create vite@latest my-scene -- --template vanilla
cd my-scene
npm install three
npm run dev
```

The core comes from `'three'`. Extra parts, such as camera controls and model loaders, come from `'three/addons/...'`. Three.js publishes often and sometimes renames things. So keep the version fixed in your lock file, and read the migration notes before you update.

### Three things are always needed

- The **scene** holds everything that exists: objects and lights.
- The **camera** says from where you look, and how wide the view is.
- The **renderer** draws what the camera sees into a `canvas` element.

```javascript
import * as THREE from 'three';

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe7ee');

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(2, 2, 5);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.append(renderer.domElement);

const box = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshNormalMaterial()
);
scene.add(box);

renderer.render(scene, camera);
```

You see a colored cube from slightly above. A visible object is usually a **mesh**: a shape, called geometry, plus a surface, called material. `MeshNormalMaterial` colors each side by its direction. It needs no light, so it is ideal for a first test. `antialias` makes the edges smooth.

### The coordinate system

Each point has three numbers.

- x grows to the right.
- y grows upward.
- z grows toward you, out of the screen.

This is a **right-handed** system. The center is (0, 0, 0), called the origin. One unit has no fixed size, but many tools and addons treat one unit as one meter. Do the same, because lights, physics and models from others then fit.

### The perspective camera

`PerspectiveCamera` makes far things smaller, like your eye. Its four values are:

1. The vertical **field of view** in degrees. Values from 35 to 75 are normal. A large value shows more and distorts the edges.
2. The **aspect ratio**, which is width divided by height. If it does not match the canvas, circles become eggs.
3. The **near** distance. What is closer is not drawn.
4. The **far** distance. What is farther is not drawn.

The visible space between near and far has the shape of a pyramid with its top cut off. It is called the **frustum**.

How large is something on the screen? Half of the visible height at a distance d is `d * tan(fov / 2)`. With this you can calculate how far away the camera must be to show an object fully.

```javascript
function distanceToFit(height, fovDegrees) {
  const halfAngle = ((fovDegrees / 2) * Math.PI) / 180;
  return height / 2 / Math.tan(halfAngle);
}

console.log(distanceToFit(2, 90).toFixed(2));
console.log(distanceToFit(2, 50).toFixed(2));
```

Output:
```text
1.00
2.14
```

An object that is 2 units high fills the view at a distance of 2.14 with a field of view of 50 degrees. Move a little farther back to leave a margin.

There is also an `OrthographicCamera`. It shows things at the same size at every distance. You use it for plans, charts and games with a fixed diagonal view.

### The picture is empty

Everybody meets the black or empty canvas. Check these causes in order.

1. The camera is inside the object. New objects and cameras all start at the origin.
2. The camera looks away. By default it looks along negative z. Use `lookAt`.
3. The object lies outside near and far.
4. The object was not added to the scene, or `render` was not called after the change.
5. The material needs light, and there is none.
6. The object is extremely small or large. Replace it with a cube of size 1 to find out.
7. The console shows an error, for example a file that was not found.

### Exercise

Show three cubes in a row with a distance of 1.5 between their centers, centered around the origin. Place the camera so that all are visible.

### Solution

```javascript
const geometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshNormalMaterial();

for (const index of [0, 1, 2]) {
  const cube = new THREE.Mesh(geometry, material);
  cube.position.x = (index - 1) * 1.5;
  scene.add(cube);
}

camera.position.set(0, 1.5, 6);
camera.lookAt(0, 0, 0);
renderer.render(scene, camera);
```

`index - 1` gives -1, 0 and 1, so the row is centered. All three meshes share one geometry and one material. This saves memory on the graphics card.

### Key points

- A scene holds objects, a camera defines the view, and a renderer draws it into a canvas.
- x points right, y up and z toward you. Treat one unit as one meter.
- A perspective camera needs a field of view, the aspect ratio, and near and far distances.
- An empty picture usually means that the camera is inside the object, looks away or that light is missing.

### Questions

Question: What does Three.js add on top of WebGL?
Answer: WebGL only knows buffers, textures and small programs for the graphics card. Three.js adds scenes, cameras, geometries, materials, lights, loaders and the math behind them, and it creates the programs for the card itself. You can still write your own when you need to.

Question: You added a cube to the scene but see nothing. What do you check?
Answer: I check if the camera is at the same place as the cube, since both start at the origin, and if it looks at the cube. Then the near and far limits, whether render was called after adding it, and whether the material needs light. The console shows loading errors.

Question: What is the difference between a perspective and an orthographic camera?
Answer: With a perspective camera, distant objects appear smaller, as for the eye. An orthographic camera keeps the size at every distance, so parallel lines stay parallel. The second suits technical plans, charts and some strategy games.

## Geometry, materials and light
A mesh has a shape and a surface. How the surface looks depends on the light. This lesson covers all three.

### Geometries

Every shape is made of triangles. A flat square needs two, a ball needs many. Ready-made shapes have parameters for size and for the number of parts.

| Class | Shape and main values |
|---|---|
| `BoxGeometry` | width, height, depth |
| `SphereGeometry` | radius, parts around, parts from top to bottom |
| `PlaneGeometry` | width, height; stands upright, facing you |
| `CylinderGeometry` | top radius, bottom radius, height, parts around |
| `ConeGeometry`, `TorusGeometry` | cone, ring |
| `ExtrudeGeometry` | a flat outline given a thickness |

A sphere with 32 parts around looks round enough in most cases. With 200, it costs forty times as many triangles and looks the same from a normal distance.

### Materials

| Material | Reacts to light | Use |
|---|---|---|
| `MeshBasicMaterial` | no | flat colors, lines, signs |
| `MeshLambertMaterial` | yes, cheap | dull surfaces on slow devices |
| `MeshStandardMaterial` | yes, realistic | the normal choice |
| `MeshPhysicalMaterial` | yes, with more features | glass, car paint, cloth |
| `MeshNormalMaterial` | no | finding errors |

`MeshStandardMaterial` follows the way that real surfaces reflect light. This is called **physically based rendering**. Two values describe a surface:

- `roughness` from 0, a mirror, to 1, chalk.
- `metalness` 0 for wood, stone, skin and plastic, 1 for bare metal. Values between are rare.

```javascript
const geometry = new THREE.SphereGeometry(0.6, 32, 16);

[0.1, 0.5, 1].forEach((roughness, index) => {
  const material = new THREE.MeshStandardMaterial({
    color: 0xcc5533,
    roughness,
    metalness: 0,
  });
  const ball = new THREE.Mesh(geometry, material);
  ball.position.set((index - 1) * 1.6, 0.6, 0);
  scene.add(ball);
});
```

`0xcc5533` is the color as a number, the same as `'#cc5533'` in CSS.

Some useful settings exist on all materials. `side: THREE.DoubleSide` draws both sides of a triangle. By default, only the front is drawn, so a plane seen from behind is invisible. `wireframe: true` shows the triangles. For `opacity` below 1 you must also set `transparent: true`.

### Lights

Without light, a standard material is black.

| Light | Like | Note |
|---|---|---|
| `AmbientLight` | light from everywhere | no direction, no shadow, looks flat alone |
| `HemisphereLight` | sky above, ground below | good, cheap base light |
| `DirectionalLight` | the sun | parallel rays, only its direction matters |
| `PointLight` | a bulb | gets weaker with distance |
| `SpotLight` | a torch | a cone with a soft edge |
| `RectAreaLight` | a window | no shadows, some materials only |

```javascript
const sky = new THREE.HemisphereLight(0xddeeff, 0x776655, 1);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(4, 6, 3);
scene.add(sky, sun);
```

A directional light shines from its position toward its `target`, which is the origin at first. The intensity numbers follow physical units, so a point light often needs a value of 20 or more, because its light falls off with the square of the distance.

Each light makes each pixel more expensive. Two or three real lights are plenty. For soft, realistic light from all sides, an **environment map** is better. The lesson on textures shows it.

### Shadows

Shadows are off by default, because they cost time. For each light with shadows, the scene is drawn once more from the position of the light, to find out what it can reach. The result is stored in a picture, the **shadow map**.

```javascript
renderer.shadowMap.enabled = true;

sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20,
});

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10),
  new THREE.MeshStandardMaterial({ color: 0xffffff })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
scene.traverse((object) => {
  if (object.isMesh && object !== floor) object.castShadow = true;
});
```

Four switches must be on: the renderer, the light, the object that throws the shadow and the object that receives it. If the shadow is missing, one of them is off, or the object is outside the box of `shadow.camera`. Add `new THREE.CameraHelper(sun.shadow.camera)` to the scene to see this box. Keep it as small as possible. The same map is then spread over a smaller area, and the shadow gets sharper.

Thin dark stripes on lit surfaces are called **shadow acne**. The map is not precise enough, so a surface shades itself. A small `sun.shadow.bias`, such as `-0.0005`, or a `normalBias` of about `0.02` removes them. Too much makes the shadow detach from the object.

### Exercise

Build a small still life: a white floor, a rough wooden-colored box, a shiny metal ball, a sun with shadows and soft light from above. Why does the metal ball look dark?

### Solution

Use the code above with `new THREE.MeshStandardMaterial({ color: 0xaa7744, roughness: 0.9 })` for the box and `{ color: 0xffffff, roughness: 0.1, metalness: 1 }` for the ball. Metal has almost no color of its own under diffuse light. It shows reflections, and there is nothing to reflect except one small highlight from the sun. An environment map gives it surroundings, and then it looks like metal.

### Key points

- Shapes are made of triangles, and more triangles cost time.
- `MeshStandardMaterial` with `roughness` and `metalness` is the normal choice, and it needs light.
- Shadows need four switches: renderer, light, casting object and receiving object.
- Metal needs an environment to reflect.

### Questions

Question: You change a mesh from MeshBasicMaterial to MeshStandardMaterial, and it turns black. Why?
Answer: The basic material ignores light and always shows its color. The standard material shows only light that reaches it. Without a light or an environment map in the scene, it is black.

Question: What do roughness and metalness mean?
Answer: Roughness says how much reflections are blurred, from a mirror at 0 to a dull surface at 1. Metalness says whether the surface behaves like metal, which has colored reflections and no diffuse color. Most materials are either 0 or 1.

Question: Shadows do not appear. What are the possible causes?
Answer: The shadow map of the renderer, castShadow on the light, castShadow on the object or receiveShadow on the ground may be off. The light type may not support shadows. Or the object is outside the shadow camera of the light, which a CameraHelper makes visible.

Question: Why are shadows expensive?
Answer: For each light with shadows, the scene is drawn again from the light's point of view, for a point light even six times. Then each pixel must compare its distance with the stored picture. Few lights, small maps and still shadows reduce the cost.

## Vectors: the math of positions and directions
You can place objects by trial and error. But as soon as something should follow, face or avoid something else, you need vectors. The math is small, and this lesson builds it from zero.

### What a vector is

A **vector** is a list of numbers that belong together, here x, y and z. It can mean two things:

- a **position**: the place (2, 0, 1)
- a **direction with a length**: go 2 to the right and 1 toward the viewer

In Three.js the class is `THREE.Vector3`. To see how it works, here are the five operations that you need most, in plain JavaScript.

```javascript
const add = (a, b) => a.map((value, i) => value + b[i]);
const sub = (a, b) => a.map((value, i) => value - b[i]);
const scale = (a, s) => a.map((value) => value * s);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const length = (a) => Math.sqrt(dot(a, a));
const normalize = (a) => scale(a, 1 / length(a));

const player = [1, 0, 2];
const goal = [4, 0, 6];

const way = sub(goal, player);
console.log("way", way, "distance", length(way));

const direction = normalize(way);
console.log("direction", direction);

const next = add(player, scale(direction, 2.5));
console.log("after 2.5 units", next);
```

Output:
```text
way [ 3, 0, 4 ] distance 5
direction [ 0.6000000000000001, 0, 0.8 ]
after 2.5 units [ 2.5, 0, 4 ]
```

- **Subtraction** gives the way from one point to another: goal minus start. This order is easy to mix up. Remember "where I want to go, minus where I am".
- The **length** is the distance. It comes from the rule of Pythagoras: the root of x*x + y*y + z*z.
- **Normalizing** divides by the length. The result has the length 1 and only says "in which direction". It is called a **unit vector**.
- **Scaling** a unit vector by 2.5 gives a step of 2.5 units.

These lines move anything toward anything. The tail `0.6000000000000001` is normal rounding in computers.

> Never normalize a vector of length 0. There is no direction, and plain code divides by zero. Three.js returns (0, 0, 0) in this case. Check the distance before you move.

### The dot product: how much do two directions agree?

For two unit vectors, the **dot product** is a number between -1 and 1. It is the cosine of the angle between them.

| Dot product | Meaning |
|---|---|
| 1 | same direction |
| between 0 and 1 | less than 90 degrees apart |
| 0 | at a right angle |
| -1 | opposite |

Can a guard see the player? Calculate the direction from guard to player, and take the dot product with the direction in which the guard looks.

```javascript
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

function canSee(forward, toTarget, fovDegrees) {
  const limit = Math.cos(((fovDegrees / 2) * Math.PI) / 180);
  return dot(forward, toTarget) >= limit;
}

const forward = [0, 0, -1];
console.log(canSee(forward, [0.6, 0, -0.8], 90));
console.log(canSee(forward, [1, 0, 0], 90));
console.log(dot([0, 1, 0], [0, 0.8, 0.6]));
```

Output:
```text
true
false
0.8
```

The last line is how light works. If a surface points up and the light comes from the direction (0, 0.8, 0.6), the surface gets 80 percent of the light. At a right angle it gets nothing.

### The cross product: a third direction

The **cross product** of two vectors gives a vector at a right angle to both. Two sides of a triangle give the direction that its surface faces, the **normal**. The camera needs it too: forward crossed with up gives right. The order matters: a crossed with b is the opposite of b crossed with a.

### In Three.js

```javascript
const enemy = new THREE.Vector3(1, 0, 2);
const target = new THREE.Vector3(4, 0, 6);

const step = target.clone().sub(enemy);
const distance = step.length();
if (distance > 0.01) {
  step.normalize().multiplyScalar(Math.min(0.5, distance));
  enemy.add(step);
}

const forward = new THREE.Vector3(0, 0, -1);
const up = new THREE.Vector3(0, 1, 0);
const right = new THREE.Vector3().crossVectors(forward, up); // (1, 0, 0)
```

One trap catches everybody: **methods change the vector on which you call them**. `target.sub(enemy)` would move the target itself. Use `clone()` first, or `new THREE.Vector3().subVectors(target, enemy)`. `Math.min` keeps the enemy from jumping past the goal.

Creating many new vectors in every frame gives the garbage collector work. In code that runs often, keep one helper vector outside the function and reuse it with `helper.copy(target).sub(enemy)`.

### Mixing two values

`a.lerp(b, t)` moves from a toward b. With t = 0 you are at a, with 0.5 in the middle, with 1 at b. The name stands for **linear interpolation**: `a + (b - a) * t`. You will use it for smooth cameras and fades.

### Exercise

An object at (0, 0, 0) should keep a distance of 3 from a visitor who stands at (1, 0, 0). Calculate the new position of the object on the line between them.

### Solution

```javascript
const visitor = new THREE.Vector3(1, 0, 0);
const position = new THREE.Vector3(0, 0, 0);

const away = position.clone().sub(visitor).normalize();
position.copy(visitor).addScaledVector(away, 3);
```

`away` is (-1, 0, 0), the direction from the visitor to the object. Three units from the visitor in this direction is (-2, 0, 0). If both stand on the same point, `away` has length 0, so choose a fixed direction for that case.

### Key points

- Target minus start gives the way. Its length is the distance, and its normalized form is the direction.
- The dot product of two unit vectors says how much they point the same way.
- The cross product gives a direction at a right angle to two others.
- Methods of `Vector3` change the vector itself. Use `clone()` or a helper vector.

### Questions

Question: How do you move an object toward a target at a constant speed?
Answer: Subtract the position of the object from the target, take the length as the distance, and normalize. Multiply the direction by the speed and the time since the last frame, limit the step to the distance, and add it to the position.

Question: What does the dot product tell you, and where is it used in 3D graphics?
Answer: For unit vectors, it is the cosine of the angle between them. It decides how much light a surface gets, if something is in front of or behind a viewer, and if it lies in a field of view.

Question: After target.sub(player), the target is in the wrong place. Why?
Answer: The methods of Vector3 change the vector on which they are called, so the target itself was overwritten with the difference. Call target.clone().sub(player), or use subVectors with a separate vector.

Question: What is a normal?
Answer: It is a unit vector that stands at a right angle on a surface and says which way it faces. It is calculated with the cross product of two sides of a triangle, and it is needed for light and for hiding back sides.

## Movement: the render loop, time and controls
One call of `render` makes one still picture. For motion you draw again and again, each time with small changes.

### The loop

```javascript
const speed = Math.PI / 2; // radians per second
let last = 0;

renderer.setAnimationLoop((now) => {
  const delta = Math.min((now - last) / 1000, 0.1);
  last = now;
  box.rotation.y += speed * delta;
  renderer.render(scene, camera);
});
```

`setAnimationLoop` calls your function before each new picture of the screen, usually 60 or 120 times per second. It passes the time in milliseconds. `delta` is the time since the last frame in seconds.

Why multiply by `delta`? Without it, the box turns by a fixed angle per frame. On a screen with 120 pictures per second, it would turn twice as fast as on one with 60. With `delta`, the speed is given per second and is the same everywhere.

Why `Math.min`? The browser stops the loop when the tab is in the background. When the user returns, the first `delta` could be several minutes, and objects would jump through walls. The limit turns this into one small step.

Angles are in **radians**. A full turn is `2 * Math.PI`. `THREE.MathUtils.degToRad(90)` converts from degrees.

### Two kinds of motion

For motion that depends on the past, such as a falling ball, add up small steps with `delta`. For motion that repeats, calculate it directly from the time. This cannot drift.

```javascript
renderer.setAnimationLoop((now) => {
  const seconds = now / 1000;
  lamp.position.x = Math.cos(seconds) * 3;
  lamp.position.z = Math.sin(seconds) * 3;
  buoy.position.y = Math.sin(seconds * 2) * 0.2;
  renderer.render(scene, camera);
});
```

Cosine and sine of the same angle give a point on a circle. Multiplied by 3, the circle has the radius 3.

### Smooth following

Something should glide to a target and slow down on arrival. Many examples use `position.lerp(target, 0.1)` in each frame. This has the same fault as before: it depends on the frame rate. The correct version uses the time.

```javascript
function follow(value, target, rate, delta) {
  return target + (value - target) * Math.exp(-rate * delta);
}

function run(framesPerSecond) {
  let value = 0;
  for (let i = 0; i < framesPerSecond; i++) {
    value = follow(value, 10, 3, 1 / framesPerSecond);
  }
  return value.toFixed(4);
}

console.log(run(30), run(60), run(120));
```

Output:
```text
9.5021 9.5021 9.5021
```

After one second, the value is the same for 30, 60 and 120 frames. Three.js offers this function as `THREE.MathUtils.damp(value, target, rate, delta)`.

### When the size changes

```javascript
function resize() {
  const { clientWidth: width, clientHeight: height } = container;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
}

new ResizeObserver(resize).observe(container);
```

After a change of `fov`, `aspect`, `near` or `far`, you must call `updateProjectionMatrix()`. Otherwise the camera keeps the old values, and the picture is stretched. A `ResizeObserver` notices every change of the element, not only of the window. Give the container a fixed size with CSS, so that the canvas inside cannot enlarge it.

The **pixel ratio** says how many real pixels a CSS pixel has. Phones have 3 or more. With 3, nine times as many pixels are calculated as with 1. A limit of 2 is hard to tell apart and much cheaper.

### Looking around

`OrbitControls` lets the user turn around a point, zoom and move.

```javascript
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);
controls.enableDamping = true;
controls.minDistance = 2;
controls.maxDistance = 12;
controls.maxPolarAngle = Math.PI / 2;
```

With damping, call `controls.update()` in the loop. It makes the movement end softly. `maxPolarAngle` stops the camera at the height of the ground. While the controls are active, do not set the camera position each frame yourself, because the two would fight.

### Drawing only when needed

A product view that stands still does not need 60 pictures per second. It drains the battery for nothing. Draw on demand instead:

```javascript
let waiting = false;

function requestRender() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    controls.update();
    renderer.render(scene, camera);
  });
}

controls.addEventListener('change', requestRender);
```

Call `requestRender()` after each change: a color, a loaded model, a new size. The flag makes sure that ten calls lead to one picture.

### Exercise

Let a ball fall from a height of 5 and bounce on the ground at y = 0. Gravity is 9.8. At each bounce it keeps 70 percent of its speed.

### Solution

```javascript
let height = 5;
let velocity = 0;

function step(delta) {
  velocity -= 9.8 * delta;
  height += velocity * delta;
  if (height < 0) {
    height = 0;
    velocity = -velocity * 0.7;
  }
}

for (let i = 0; i < 100; i++) step(0.01);
console.log(height.toFixed(2), velocity.toFixed(2));
for (let i = 0; i < 100; i++) step(0.01);
console.log(height.toFixed(2), velocity.toFixed(2));
```

Output:
```text
0.05 -9.80
2.01 -2.77
```

Change the speed first and then the position. This order is more stable than the other one. In the scene, call `step(delta)` in the loop and set `ball.position.y = height + radius`.

### Key points

- `setAnimationLoop` calls your function for each picture. Multiply speeds by the time since the last frame.
- Limit very long steps, because a tab in the background is paused.
- After a change of size, update aspect, projection matrix and renderer size.
- Limit the pixel ratio to about 2, and draw on demand if nothing moves.

### Questions

Question: Why does an object turn twice as fast on some screens, and how do you prevent it?
Answer: The loop runs once per picture of the screen, and some screens show 120 per second instead of 60. Multiply the speed by the time since the last frame, so that the movement per second is the same everywhere.

Question: The picture is stretched after the window was resized. What is missing?
Answer: The aspect ratio of the camera must be set to the new width divided by height, followed by updateProjectionMatrix. The renderer also needs setSize. Without the call, the camera goes on using the old projection.

Question: Why is lerp with a fixed factor per frame not independent of the frame rate?
Answer: The factor is applied once per frame, so twice as many frames bring the value closer to the target in the same time. Use a factor based on time, one minus exp of minus rate times delta, which MathUtils.damp does for you.

Question: How do you save battery in a scene that is mostly still?
Answer: Draw only when something changed: after camera movement, a new size, a loaded texture or a change of state. A flag combines several requests into one frame. Also limit the pixel ratio.
