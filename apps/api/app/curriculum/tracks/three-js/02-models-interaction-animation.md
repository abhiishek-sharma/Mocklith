---
title: Models, textures and interaction
level: intermediate
---

## Groups, matrices and coordinate spaces
A table lamp has a foot, an arm and a head. If you turn the arm, the head must move with it. If you move the lamp, all parts follow. You get this by putting objects inside other objects.

### Parents and children

Every object in Three.js can have children. `THREE.Group` is an object without a shape, made for this purpose.

```javascript
const lamp = new THREE.Group();
const arm = new THREE.Group();
const head = new THREE.Mesh(headGeometry, material);

lamp.add(foot, arm);
arm.position.y = 0.2;      // the joint, just above the foot
arm.add(pole, head);
head.position.y = 1.5;     // measured from the joint

arm.rotation.z = -0.4;     // pole and head turn around the joint
lamp.position.x = 3;       // everything moves
```

`position`, `rotation` and `scale` of an object are always relative to its parent. This is the **local space**. The place in the whole scene is the **world space**. The head has the local position (0, 1.5, 0), but in the world it is somewhere else.

This also solves a common problem: an object turns around the wrong point. Objects turn around their own origin. Put the object into a group, move it inside the group so that the wanted point is at the origin of the group, and turn the group.

### What a matrix does

For each object, Three.js combines position, rotation and scale into one **matrix**, a table of 4 by 4 numbers. A matrix times a point gives a new point. The good thing about matrices is that you can multiply them: the product does both steps at once. So the whole chain "head in arm in lamp in scene" becomes one matrix.

You can understand it in two dimensions. There, 3 by 3 numbers are enough.

```javascript
const multiply = (a, b) =>
  a.map((row) => b[0].map((_, c) => row.reduce((s, v, i) => s + v * b[i][c], 0)));
const move = (x, y) => [[1, 0, x], [0, 1, y], [0, 0, 1]];
const turn = (degrees) => {
  const angle = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(angle), Math.sin(angle)].map(Math.round);
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
};
const apply = (m, [x, y]) => m.slice(0, 2).map(([a, b, t]) => a * x + b * y + t);

const point = [1, 0];
const moveAfterTurn = multiply(move(5, 0), turn(90));
const turnAfterMove = multiply(turn(90), move(5, 0));
console.log(apply(moveAfterTurn, point));
console.log(apply(turnAfterMove, point));
```

Output:
```text
[ 5, 1 ]
[ 0, 6 ]
```

`Math.round` is used only because the example turns by 90 degrees. Look at the extra column: it holds the movement. This is why 3D uses four columns and not three. And look at the result: **the order matters**. The matrix on the right is applied first. "Turn, then move" puts the point next to (5, 0). "Move, then turn" swings it around the origin.

Three.js always scales first, then rotates, then moves. This is what you expect from an object that keeps its place while it turns.

### The path to the screen

| Space | Reached with |
|---|---|
| local | the numbers of the geometry |
| world | `object.matrixWorld`, product of all parents |
| camera, or view | `camera.matrixWorldInverse` |
| clip | `camera.projectionMatrix`, which adds perspective |
| screen | division by the fourth number, then scaling to pixels |

### Changing between spaces

```javascript
const place = new THREE.Vector3();
head.getWorldPosition(place);

const local = lamp.worldToLocal(place.clone());
const tip = head.localToWorld(new THREE.Vector3(0, 0.3, 0));
```

Always ask in which space a number is. Distances between two objects are only right if both are in the same space. A test on `head.position` of two lamps would say that they are at the same place.

World matrices are calculated during `render`. If you move an object and ask for its world position right after, `getWorldPosition` updates the chain for you. If you read `matrixWorld` yourself, call `object.updateWorldMatrix(true, false)` first.

To give an object a new parent without a jump, use `newParent.attach(object)`. `add` keeps the local numbers, so the object jumps. `attach` keeps the place in the world.

### Scale with care

A scale of (2, 1, 1) on a parent stretches its turned children in strange ways. Scale the geometry or the mesh itself, and leave groups at 1. A negative scale mirrors the object.

### Exercise

Build a tiny solar system: the earth circles the sun at a distance of 5 once in 10 seconds, and the moon circles the earth at a distance of 1 once in 2 seconds. Use groups and no sine or cosine.

### Solution

```javascript
const earthOrbit = new THREE.Group();
const moonOrbit = new THREE.Group();
earth.position.x = 5;
moonOrbit.position.x = 5;
moon.position.x = 1;

earthOrbit.add(earth, moonOrbit);
moonOrbit.add(moon);
scene.add(sun, earthOrbit);

function animate(seconds) {
  earthOrbit.rotation.y = (seconds / 10) * Math.PI * 2;
  moonOrbit.rotation.y = (seconds / 2) * Math.PI * 2;
}
```

Each group turns, and the children in it are carried along. The moon belongs to `moonOrbit` and not to the earth, so the earth can turn around itself without moving the moon.

### Key points

- Position, rotation and scale are relative to the parent. World space is relative to the scene.
- A matrix combines movement, rotation and scale, and matrices can be multiplied into one.
- The order counts. Three.js scales, then rotates, then moves.
- Use a group as a joint, and `attach` to change the parent without a jump.

### Questions

Question: What is the difference between local and world space?
Answer: Local values are relative to the parent object, world values to the scene. An object at local (0, 1, 0) in a parent at (5, 0, 0) stands at (5, 1, 0) in the world. For distances and hits, both values must be in the same space.

Question: Why are 4 by 4 matrices used and not 3 by 3?
Answer: A 3 by 3 matrix can rotate and scale, but it always keeps the origin in place, so it cannot move a point. The fourth column holds the movement, and the fourth row makes perspective possible. So one matrix type covers all steps, and they can be multiplied.

Question: An object should turn around its edge and not around its center. How?
Answer: Put it into a group and shift it inside the group, so that the edge lies at the origin of the group. Then turn the group. The other way is to translate the geometry itself once.

Question: What is the difference between add and attach?
Answer: Both change the parent. add keeps the local position, so the object usually jumps in the world. attach calculates new local values, so that the object stays where it is on the screen.

## Rotations: Euler angles and quaternions
Rotation in 3D is harder than it looks. Three.js offers two ways to write it, and both always describe the same rotation: `object.rotation` and `object.quaternion`.

### Euler angles

`rotation` holds three angles, one around each axis, in radians. This is easy to read: `rotation.y` turns an object like a person who turns on the spot.

The three turns are applied in a fixed order, normally `'XYZ'`. As with matrices, another order gives another result. For a camera that looks around, use `'YXZ'`: first left and right, then up and down, so the horizon stays level.

```javascript
camera.rotation.order = 'YXZ';
camera.rotation.y = yaw;     // left and right
camera.rotation.x = pitch;   // up and down
```

Euler angles have a weak spot. If the middle turn is 90 degrees, the first and the third turn around the same axis. One direction of freedom is lost. This is **gimbal lock**. Also, blending two sets of angles number by number gives odd, wobbling movements.

### Quaternions, without fear

Any rotation in space, however complicated, can be described as **one turn by one angle around one axis**. A **quaternion** stores exactly this in four numbers:

- x, y, z = axis times the sine of half the angle
- w = the cosine of half the angle

You never have to write these numbers by hand. But it helps to have seen them once.

```javascript
function fromAxisAngle([x, y, z], degrees) {
  const half = (degrees * Math.PI) / 360;
  const s = Math.sin(half);
  return [x * s, y * s, z * s, Math.cos(half)];
}

function multiply([ax, ay, az, aw], [bx, by, bz, bw]) {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function rotate([x, y, z], q) {
  const inverse = [-q[0], -q[1], -q[2], q[3]];
  return multiply(multiply(q, [x, y, z, 0]), inverse).slice(0, 3);
}

const show = (v) => v.map((n) => (Math.round(n * 1000) / 1000 || 0)).join(" ");
const quarter = fromAxisAngle([0, 1, 0], 90);
console.log(show(quarter));
console.log(show(multiply(quarter, quarter)));
console.log(show(rotate([1, 0, 0], quarter)));
```

Output:
```text
0 0.707 0 0.707
0 1 0 0
0 0 -1
```

Two quarter turns multiplied give a half turn: (0, 1, 0, 0) is 180 degrees around y. A quarter turn around y takes the x direction to minus z. What you should remember:

- Multiplying two quaternions means doing one rotation after the other. The one on the right is applied first.
- The **inverse** turns back.
- The length of a rotation quaternion is always 1. After thousands of multiplications, rounding makes it drift, so call `normalize()` now and then.
- q and -q describe the same rotation.

### Using them in Three.js

```javascript
const yAxis = new THREE.Vector3(0, 1, 0);
const quarter = new THREE.Quaternion().setFromAxisAngle(yAxis, Math.PI / 2);

ship.quaternion.multiply(quarter);     // around the ship's own axis
ship.quaternion.premultiply(quarter);  // around the axis of the parent

const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
ship.position.addScaledVector(forward, speed * delta);
```

The difference between `multiply` and `premultiply` is a common question. Imagine a plane that has rolled to its side. "Turn left" around its own axis and "turn left" around the axis of the world are two different movements.

To make one direction become another, for example to stand a tree at a right angle on a slope, use `setFromUnitVectors(up, normal)`.

### Smooth turning with slerp

**Slerp** moves from one rotation to another on the shortest way, with constant speed.

```javascript
const goal = new THREE.Quaternion();
const helper = new THREE.Object3D();

function turnToward(object, target, delta) {
  helper.position.copy(object.position);
  helper.lookAt(target);
  goal.copy(helper.quaternion);
  object.quaternion.rotateTowards(goal, 2 * delta);
}
```

The helper answers the question "how would the object be turned if it looked at the target?". `rotateTowards` then turns by at most 2 radians per second. For a soft arrival, use `slerp(goal, 1 - Math.exp(-5 * delta))`.

`lookAt` turns the positive z axis of an object toward the target. For cameras and lights it is the negative z axis, because a camera looks that way. So if your model looks backward, its front points to negative z in the file. Put the model into a group and turn it inside by `Math.PI`.

### Which one when?

| Task | Use |
|---|---|
| spin around one axis, simple editor fields | `rotation` |
| camera with yaw and pitch | `rotation` with order `'YXZ'` |
| turn around any axis, combine rotations | `quaternion` |
| blend between two rotations | `quaternion` with `slerp` |
| look at something | `lookAt` |

### Exercise

A cannon can turn left and right by at most 45 degrees from straight ahead, which is negative z. Given a target on the ground, calculate the angle around y and limit it.

### Solution

```javascript
function aim(cannon, target) {
  const angle = Math.atan2(-(target.x - cannon.x), -(target.z - cannon.z));
  const limit = Math.PI / 4;
  return Math.min(limit, Math.max(-limit, angle));
}

const degrees = (radians) => Math.round((radians * 180) / Math.PI);
const cannon = { x: 0, z: 0 };
console.log(degrees(aim(cannon, { x: 0, z: -5 })) || 0);
console.log(degrees(aim(cannon, { x: -3, z: -5 })));
console.log(degrees(aim(cannon, { x: 9, z: -1 })));
```

Output:
```text
0
31
-45
```

`Math.atan2` gives the angle of a direction in a plane, for all four quarters and without a division by zero. A positive turn around y goes to the left when you look along negative z. With a single axis, a plain angle is simpler than a quaternion.

### Key points

- Euler angles are three turns in a fixed order. They are easy to read but suffer from gimbal lock.
- A quaternion stores one axis and one angle, and quaternions combine and blend cleanly.
- `multiply` turns around the object's own axis, and `premultiply` around the parent's axis.
- Use `slerp` or `rotateTowards` for smooth turning.

### Questions

Question: What is gimbal lock?
Answer: With Euler angles, the turns are applied one after another. If the middle one is 90 degrees, the first and last axis coincide, and one direction of rotation is lost. Quaternions do not have this problem, because they describe a single turn around a single axis.

Question: What do the four numbers of a quaternion mean?
Answer: The first three are the axis of the rotation multiplied by the sine of half the angle, and the fourth is the cosine of half the angle. For rotations its length is 1. In practice you create it from an axis and an angle or with lookAt, and do not write the numbers yourself.

Question: Why blend rotations with slerp instead of blending Euler angles?
Answer: Slerp follows the shortest arc with constant speed. Blending three angles separately can take detours, wobble and turn the long way around at the jump from 359 to 0 degrees.

Question: What is the difference between q.multiply(r) and q.premultiply(r) for an object?
Answer: multiply applies r in the object's own space, so a turn around y uses the object's current up axis. premultiply applies r in the space of the parent, so the axis does not depend on how the object is already turned.

## Textures, color and environment light
A surface of one color looks like plastic. **Textures** are pictures that are laid over the triangles. They carry not only color but also other values.

### How a picture gets on a shape

Each corner of each triangle has two more numbers, u and v, from 0 to 1. They say which point of the picture belongs there. These are the **UV coordinates**. The ready-made shapes have them. For your own models, the artist creates them in a tool such as Blender.

```javascript
const loader = new THREE.TextureLoader();
const color = await loader.loadAsync('/textures/oak-color.jpg');
color.colorSpace = THREE.SRGBColorSpace;
color.wrapS = color.wrapT = THREE.RepeatWrapping;
color.repeat.set(4, 4);
color.anisotropy = 8;

const floorMaterial = new THREE.MeshStandardMaterial({
  map: color,
  roughness: 0.8,
});
```

`RepeatWrapping` with `repeat` lays the picture like tiles. `anisotropy` keeps it sharp when you look along the floor.

### The maps of a standard material

| Property | Holds | Color space |
|---|---|---|
| `map` | the color | sRGB |
| `emissiveMap` | glowing parts | sRGB |
| `normalMap` | small bumps, as directions | none |
| `roughnessMap` | rough and smooth areas | none |
| `metalnessMap` | metal or not | none |
| `aoMap` | darker corners | none |
| `alphaMap` | transparent areas | none |

A **normal map** does not change the shape. It only changes the direction that the light calculation uses. So a flat wall looks as if it had bricks, but its outline stays flat.

### Why color spaces matter

Pictures are stored in **sRGB**. This format gives dark tones more room, because the eye sees them better. The value 0.5 in sRGB is not half as much light as 1. It is about a fifth. Light must be calculated with real amounts, which are called **linear** values.

```javascript
const toLinear = (v) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

console.log(toLinear(0.5).toFixed(3));
console.log(toLinear(0.7354).toFixed(3));
```

Output:
```text
0.214
0.500
```

So Three.js must know which pictures hold colors. Then it converts them before the calculation, and converts the result back for the screen. If you forget `SRGBColorSpace` on a color map, it looks pale and washed out. If you set it on a normal map, the directions are bent and the light looks wrong. The loader for glTF models sets this for you.

### Bright scenes on a limited screen

Light in a scene can be much brighter than white on a screen. **Tone mapping** presses the range together, like a camera does.

```javascript
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
```

It changes colors a little. If a product color must match exactly, compare with `THREE.NoToneMapping`, `THREE.NeutralToneMapping` and the original.

### Environment maps

Real light comes from everywhere: sky, walls, windows. An **environment map** is a picture of all directions around the scene. Standard materials use it for soft light and for reflections. It is the greatest improvement you can make with a few lines.

```javascript
import { RoomEnvironment } from
  'three/addons/environments/RoomEnvironment.js';

const generator = new THREE.PMREMGenerator(renderer);
scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.8;
```

`RoomEnvironment` is a small made-up room, so you need no file. For a real place, load an HDR picture, which stores very bright values, and set its `mapping` to `THREE.EquirectangularReflectionMapping`. `scene.environment` lights the objects. `scene.background` shows a picture behind them. You can set one without the other.

### What a texture costs

On the graphics card, a JPG is unpacked. A picture of 4096 by 4096 pixels needs four bytes per pixel, plus a third for **mipmaps**, which are smaller copies for distant surfaces. The size of the file does not matter.

```javascript
const megabytes = (width, height) =>
  Math.round((width * height * 4 * 4) / 3 / 1024 / 1024);

console.log(megabytes(4096, 4096), megabytes(1024, 1024));
```

Output:
```text
85 5
```

Ten such pictures can end the visit on a phone. Use the smallest size that looks good, often 1024. For larger scenes, use the **KTX2** format, which stays compressed on the card. It needs its own loader and a tool to create the files.

### Exercise

A wall uses a color map, a normal map and a roughness map. A colleague set `SRGBColorSpace` on all three "to be safe". What does the user see, and how do you correct it?

### Solution

The bumps look too strong or are lit from wrong directions, and the surface is smoother or rougher in the wrong places, because the numbers were bent by a color conversion. Set `colorSpace` to `THREE.SRGBColorSpace` only for the color map, and leave the other two at `THREE.NoColorSpace`, which is the default. If the textures were already shown once, set `needsUpdate = true` on them.

### Key points

- UV coordinates say which point of a picture belongs to a corner of a triangle.
- Color textures need `SRGBColorSpace`. Maps that hold numbers do not.
- An environment map gives soft light and reflections, and metal needs it.
- Memory depends on the number of pixels, not on the size of the file.

### Questions

Question: Why do you set the sRGB color space on a color texture but not on a normal map?
Answer: A color picture is stored in sRGB and must be converted to linear light before the calculation. A normal map holds directions as plain numbers. Converting them would change the directions and give wrong light.

Question: What does a normal map do, and what can it not do?
Answer: It changes the direction of the surface per pixel for the light calculation, so small bumps seem to exist. It does not move any corner, so the outline and the shadow of the object stay flat, and the trick fails when you look along the surface.

Question: A texture file has only 400 kilobytes but the page runs out of memory. Why?
Answer: The file is compressed, but the graphics card holds the unpacked pixels, four bytes each, plus mipmaps. A 4096 by 4096 picture needs about 85 megabytes. Use smaller pictures or a format that stays compressed on the card, such as KTX2.

Question: What is tone mapping?
Answer: The calculated light can be brighter than the screen can show. Tone mapping maps this wide range to the range of the screen with a curve, so bright areas keep detail. It shifts colors slightly, which matters for exact product colors.

## Loading models and playing animations
Complex shapes are made in 3D programs. The best format to bring them to the web is **glTF**. It holds meshes, materials, textures, a tree of objects and animations. A `.glb` file has all of this in one binary file.

### Loading

```javascript
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

async function loadModel(address) {
  const gltf = await loader.loadAsync(address);
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  return gltf;
}

try {
  const chair = await loadModel('/models/chair.glb');
  scene.add(chair.scene);
} catch (error) {
  showMessage('The model could not be loaded.');
}
```

`gltf.scene` is a group. `gltf.animations` is a list of clips. `traverse` visits an object and everything below it. In Vite, files in the folder `public` are served from `/`.

Show progress for large files. The second parameter of `loadAsync` is a function that receives `loaded` and `total`. A `THREE.LoadingManager`, which you pass to several loaders, counts files together.

Ask the artist for three things, and you avoid most trouble: one unit is one meter, y points up, and the origin lies where the object touches the floor. Parts that should move or change color need their own object with a clear name. You then find them in code with `gltf.scene.getObjectByName('Seat')`.

### The model does not appear

Measure it, before you guess.

```javascript
function frame(object, camera, controls) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = size.length() / 2;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const distance = radius / Math.sin(fov / 2);

  camera.position.set(0.6, 0.5, 1).normalize();
  camera.position.multiplyScalar(distance).add(center);
  camera.near = distance / 100;
  camera.far = distance * 100;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
  return size;
}
```

`Box3` is the smallest box around the object. The function moves the camera so far away that a ball around this box fits into the view. It returns the size. A chair with a size of 90 was made in centimeters, so scale the group by 0.01.

### Making files small

Artists deliver models that are far too detailed for the web. Command line tools such as `gltf-transform` can reduce them.

- Compress the shape with **Draco** or **Meshopt**. The loader then needs a decoder, set with `setDRACOLoader` or `setMeshoptDecoder`.
- Resize textures and convert them to WebP or KTX2.
- Remove parts that nobody sees, and join parts with the same material.

A good goal for a product on a phone is a file of a few megabytes and up to about 100,000 triangles.

### Playing clips

An animation clip is a list of values over time, for example the rotation of each bone. An `AnimationMixer` plays clips on one object. It keeps the time, so you must tell it how much has passed.

```javascript
const mixer = new THREE.AnimationMixer(robot.scene);
const actions = Object.fromEntries(
  robot.animations.map((clip) => [clip.name, mixer.clipAction(clip)])
);

let current = actions.Idle;
current.play();

function play(name, seconds = 0.3) {
  const next = actions[name];
  if (next === current) return;
  next.reset().play();
  current.crossFadeTo(next, seconds);
  current = next;
}

function animate(delta) {
  mixer.update(delta);
}
```

`crossFadeTo` blends from one clip to the other, so the figure does not jump from standing to running. For a clip that should play once, such as a jump:

```javascript
actions.Jump.setLoop(THREE.LoopOnce);
actions.Jump.clampWhenFinished = true;
mixer.addEventListener('finished', () => play('Idle'));
```

Without `clampWhenFinished`, the figure snaps back to its first pose for a moment.

Besides bones, a clip can change **morph targets**. These are second shapes of the same mesh, such as a smiling face. You blend them by hand with `mesh.morphTargetInfluences[0] = 0.5`, where 0 is the normal shape and 1 the full second shape.

### Many copies of one model

Do not load the file ten times. Load it once and copy the group with `clone()`. The copies share geometry and materials. If you change the color of one copy, all change, so give that one its own material with `material.clone()`.

A figure with a **skeleton** is different. Its mesh moves with bones, and a normal clone would still be moved by the bones of the original. Use `clone` from `'three/addons/utils/SkeletonUtils.js'`, and give each copy its own mixer.

### Exercise

A door model has a clip named `Open` of one second. Write `setOpen(open)` that plays it forward or backward, also if the user clicks again in the middle.

### Solution

```javascript
const action = mixer.clipAction(THREE.AnimationClip.findByName(clips, 'Open'));
action.setLoop(THREE.LoopOnce);
action.clampWhenFinished = true;

function setOpen(open) {
  action.timeScale = open ? 1 : -1;
  if (!open && action.time === 0) return;
  action.paused = false;
  action.play();
}
```

The sign of `timeScale` sets the direction. When a clip has finished with `clampWhenFinished`, it is paused, so `paused` must be set to `false`. The code does not call `reset()`, because this would jump back to the start. So a click in the middle reverses the movement from the present position.

### Key points

- Use glTF, best as `.glb`, and handle the case that loading fails.
- Measure a model with `Box3` to find its size and center, and place the camera to fit.
- A mixer plays the clips of one object and needs `update(delta)` in each frame.
- Load once and clone. Use the clone function of `SkeletonUtils` for figures with bones.

### Questions

Question: A loaded model is not visible. How do you find the reason?
Answer: I check that the promise was fulfilled and the scene of the file was added. Then I measure it with Box3. Often it is a hundred times too large or small, or far from the origin. I move the camera to fit the box, and check that there is light.

Question: Why is glTF preferred over formats such as OBJ on the web?
Answer: It is made for fast delivery: data is binary and can go to the graphics card with little work. It contains materials for physically based rendering, the object tree and animations in one file, and it supports compression. OBJ is text and has only shapes and simple materials.

Question: You cloned an animated character, but the copy does not move correctly. Why?
Answer: The normal clone does not connect the copied mesh to its own copied bones. The clone function in SkeletonUtils does this. Each copy also needs its own AnimationMixer.

Question: How do you change from walking to running without a jump?
Answer: Start the running action and blend with crossFadeTo over a short time, such as 0.3 seconds. The mixer mixes both clips by weight during that time, as long as update is called in each frame.

## Picking objects with the mouse
In HTML, each element receives its own click. On a canvas, there is only one element. Three.js must find out which object lies under the pointer.

### Casting a ray

Imagine a straight line from the camera through the pointer into the scene. The first object that it meets is the one that the user sees there. This is **raycasting**.

```javascript
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function pick(event, objects) {
  const area = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - area.left) / area.width) * 2 - 1;
  pointer.y = -((event.clientY - area.top) / area.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(objects, true)[0] ?? null;
}
```

The pointer must be given in **normalized device coordinates**: x from -1 at the left to 1 at the right, y from -1 at the bottom to 1 at the top. In the browser, y grows downward, so there is a minus sign. Subtract the position of the canvas, or the result is wrong as soon as it does not start in the corner of the window.

```javascript
function toDevice(x, y, area) {
  return [
    ((x - area.left) / area.width) * 2 - 1,
    -((y - area.top) / area.height) * 2 + 1,
  ];
}

const area = { left: 100, top: 50, width: 800, height: 400 };
console.log(toDevice(100, 50, area));
console.log(toDevice(500, 250, area).map((n) => n || 0));
console.log(toDevice(900, 450, area));
```

Output:
```text
[ -1, 1 ]
[ 0, 0 ]
[ 1, -1 ]
```

### What a hit tells you

`intersectObjects` returns a list, sorted by distance. Each hit has `object`, `distance`, `point` in world space, `face` with its `normal` in local space, and `uv`.

With a loaded model, `object` is often a small part, such as a screw. You want the whole chair. Mark the group when you create it, and walk up from the hit.

```javascript
chair.scene.userData.productId = 'chair-1';

function findProduct(object) {
  let current = object;
  while (current && !current.userData.productId) current = current.parent;
  return current;
}
```

`userData` is an object for your own notes on each 3D object.

### Hover and click

```javascript
let hovered = null;

renderer.domElement.addEventListener('pointermove', (event) => {
  const hit = pick(event, products);
  const next = hit && findProduct(hit.object);
  if (next === hovered) return;
  if (hovered) highlight(hovered, false);
  if (next) highlight(next, true);
  hovered = next;
  renderer.domElement.style.cursor = next ? 'pointer' : 'auto';
});
```

For a click, compare the place of `pointerdown` and `pointerup`. With `OrbitControls`, every turn of the camera ends with a click event, and you do not want to select something each time. If the pointer moved more than about 5 pixels, ignore it.

### Dragging on the ground

A ray can also be cut with a mathematical plane that is not visible.

```javascript
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

function dragTo(event, object, offset) {
  pick(event, []);
  if (raycaster.ray.intersectPlane(ground, hitPoint)) {
    object.position.copy(hitPoint).add(offset);
  }
}
```

`offset` is the difference between the object and the point where the user grabbed it. Without it, the object jumps so that its center is under the pointer. Turn the orbit controls off during the drag with `controls.enabled = false`.

### When it is slow

For a mesh, Three.js first tests a ball around it and then **every triangle**. With a model of a million triangles, each pointer movement is heavy. You can:

- test only a list of objects that can be picked, not the whole scene
- test at most once per frame
- use a simple invisible shape for the test, such as a box around the model
- use a search tree for triangles, which the package `three-mesh-bvh` provides

The helper shape can simply have `visible = false`. The renderer skips it, but the ray still finds it, because the raycaster looks at **layers** and not at `visible`. This has another side: objects that you have hidden can be picked by mistake. Take them off the list, or check `visible` of the hit and its parents.

### Labels and buttons in the scene

To place an HTML label on a 3D point, do the reverse: project the point to the screen.

```javascript
const place = new THREE.Vector3();

function updateLabel(label, object, width, height) {
  object.getWorldPosition(place).project(camera);
  const inFront = place.z < 1;
  label.hidden = !inFront;
  const x = ((place.x + 1) / 2) * width;
  const y = ((1 - place.y) / 2) * height;
  label.style.transform = `translate(${x}px, ${y}px)`;
}
```

HTML labels are sharp, can be selected and work with screen readers. The addon `CSS2DRenderer` does the same for you.

### Exercise

Users complain that clicking on a product sometimes selects the one behind it. The list `products` contains groups. The code uses `hits[hits.length - 1]`. Explain and correct it. What else should happen if the nearest hit is a wall?

### Solution

The hits are sorted from near to far, so the last one is the farthest. Take `hits[0]`. If a wall can hide products, the wall must be in the tested list as well. Otherwise the ray passes through it, and the user selects something that is not visible. If the first hit is the wall, `findProduct` returns `null`, and nothing is selected.

### Key points

- Convert the pointer to the range from -1 to 1, relative to the canvas and with y turned around.
- Hits are sorted by distance. Walk up the parents to find the object that you mean.
- A click after a camera movement should not select anything.
- Every triangle of a tested mesh is checked, so test few and simple objects.

### Questions

Question: How do you find out which object the user clicked?
Answer: I convert the pointer position to normalized device coordinates relative to the canvas, set up a Raycaster from the camera and intersect it with the list of objects. The first hit is the nearest. Then I walk up its parents until I reach the group that stands for the whole thing.

Question: Picking works in a full-screen page but is wrong inside a page with a header. Why?
Answer: The code probably divides the pointer position by the window size. It must subtract the position of the canvas and divide by the size of the canvas, which getBoundingClientRect gives.

Question: Hovering over a detailed model makes the page slow. What can you do?
Answer: The raycaster checks each triangle. Test against a simple invisible shape, limit the list of tested objects, run the test once per frame at most, or use a tree structure over the triangles.

Question: How do you attach an HTML label to a 3D object?
Answer: Take the world position of the object and call project with the camera. This gives values from -1 to 1, which are converted to pixels of the canvas. Update the position when the camera or object moves, and hide the label if the point is behind the camera.

## Your own geometry, points and lines
Ready shapes and loaded models do not cover everything. A terrain from height data, a cloud of measured points, a curve in a chart: for these you fill the buffers yourself.

### What a geometry consists of

A `BufferGeometry` holds **attributes**. Each is a flat array of numbers with a fixed count per corner point, called a **vertex**.

```javascript
const geometry = new THREE.BufferGeometry();

const positions = new Float32Array([
  0, 0, 0, // corner 0
  1, 0, 0, // corner 1
  1, 1, 0, // corner 2
  0, 1, 0, // corner 3
]);
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setIndex([0, 1, 2, 0, 2, 3]);
geometry.computeVertexNormals();
```

The 3 says that three numbers belong together. The **index** lists the corners of each triangle. The square has two triangles, and they share the corners 0 and 2. Without an index, you would store these twice.

The order of the three corners decides which side is the front: seen from the front, they go **counterclockwise**. In the wrong order, the triangle is invisible from where you look, because back sides are not drawn.

`computeVertexNormals` calculates the direction of the surface at each corner, which light needs. A shared corner gets the average, so edges look round. For a hard edge, as on a box, the corner must exist several times, once for each side. This is why `BoxGeometry` has 24 corner points and not 8.

### A terrain from heights

The core is plain arithmetic, so you can test it without a picture.

```javascript
export function buildGrid(columns, rows, heightAt) {
  const positions = [];
  const index = [];
  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < columns; x++) {
      positions.push(x, heightAt(x, z), z);
      if (x === columns - 1 || z === rows - 1) continue;
      const a = z * columns + x;
      const b = a + 1;
      const c = a + columns;
      index.push(a, c, b, b, c, c + 1);
    }
  }
  return { positions: new Float32Array(positions), index };
}

const grid = buildGrid(3, 2, (x, z) => x * z);
console.log(grid.positions.length / 3, "points");
console.log(grid.index.length / 3, "triangles");
console.log(grid.index.slice(0, 6).join(" "));
console.log(Array.from(grid.positions.slice(12, 18)).join(" "));
```

Output:
```text
6 points
4 triangles
0 3 1 1 3 4
1 1 1 2 2 1
```

For the test, a row of 3 points and 2 rows give 2 cells, each with 2 triangles. The order `a, c, b` goes counterclockwise when seen from above, so the ground is visible from the sky.

### Changing it later

```javascript
const attribute = geometry.getAttribute('position');
attribute.setY(4, 2.5);
attribute.needsUpdate = true;
geometry.computeVertexNormals();
geometry.computeBoundingSphere();
```

The numbers live in JavaScript and as a copy on the graphics card. `needsUpdate` sends them again. The **bounding sphere** is the ball around the shape that Three.js uses to skip objects outside the view. If you move the corners and forget to update it, the object can vanish while it should still be visible. The number of corners cannot grow afterwards. Reserve enough room and show a part with `geometry.setDrawRange(0, count)`.

### Points

```javascript
const count = 20000;
const spread = new Float32Array(count * 3);
for (let i = 0; i < spread.length; i++) {
  spread[i] = THREE.MathUtils.randFloatSpread(20);
}
const snow = new THREE.BufferGeometry();
snow.setAttribute('position', new THREE.BufferAttribute(spread, 3));

const flakes = new THREE.Points(
  snow,
  new THREE.PointsMaterial({
    size: 0.05,
    map: flakeTexture,
    transparent: true,
    depthWrite: false,
  })
);
scene.add(flakes);
```

Each corner becomes a small square that always faces the camera. 20,000 points are cheap, because they are drawn in one step. `depthWrite: false` stops the transparent border of one flake from hiding the flakes behind it. To move the snow, move the whole object or do the calculation on the graphics card, as shown in the lesson on shaders. Changing 60,000 numbers per frame in JavaScript is possible, but it costs time.

### Lines

`THREE.Line` connects points one after another, and `THREE.LineSegments` draws pairs. Their width is one pixel on most systems, whatever you set as `linewidth`. For thick lines, use `Line2` from the addons, which builds the line from triangles.

A smooth path through some points comes from a curve:

```javascript
const path = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(2, 1, 0),
  new THREE.Vector3(4, 0, 2),
]);
const tube = new THREE.Mesh(
  new THREE.TubeGeometry(path, 64, 0.05, 8),
  new THREE.MeshStandardMaterial({ color: 0x3366aa })
);
drone.position.copy(path.getPointAt(progress)); // progress from 0 to 1
```

`getPointAt` moves with constant speed along the curve. `getPoint` is faster in some parts and slower in others.

### Text

`TextGeometry` from the addons makes solid letters from a font file. For labels, HTML over the canvas or a texture that you draw with a 2D canvas is usually better and cheaper.

### Exercise

Your terrain is visible only from below. Give the reason and two ways to correct it. Which one is better?

### Solution

The triangles go around in the wrong direction, so their front points down. You can swap two corners in the index, or set `side: THREE.DoubleSide` on the material. Swapping is better. The normals then point up, so the light is right, and the graphics card can go on skipping back sides, which saves work.

### Key points

- A geometry has attributes per corner point and an index that forms triangles.
- Corners go counterclockwise when seen from the front.
- After a change, set `needsUpdate`, and update normals and the bounding sphere.
- `Points` draws many particles in one step. Lines are one pixel wide, so use `Line2` for thick ones.

### Questions

Question: What is the index of a geometry for?
Answer: It lists which corner points form each triangle, so corners that belong to several triangles are stored once. This saves memory, and the graphics card can reuse results for shared corners.

Question: Why does a box have 24 vertices and not 8?
Answer: Each vertex has one normal. At a corner of a box, three sides meet, and each needs its own direction for hard edges and also its own texture coordinates. So each of the 8 corners is stored three times.

Question: You move the vertices of a mesh, and it sometimes disappears at the edge of the screen. Why?
Answer: Three.js skips objects whose bounding sphere is outside the view, and this sphere still fits the old shape. Call computeBoundingSphere after the change, or turn off frustumCulled for this object.

Question: A triangle that you built yourself is not visible. What could be wrong?
Answer: Its corners may be in clockwise order, so you are looking at the back side, which is not drawn. The normals may be missing, so a lit material is black. Or the position attribute was changed without needsUpdate.
