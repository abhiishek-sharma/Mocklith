---
title: Project: a room planner
level: advanced
---

## Plan the room and write the rules
You now build a room planner. The user sees a room, adds furniture, drags it around, turns it and shares the plan as a link. The project uses almost everything from this course: scene, light, picking, dragging, matrices, memory and tests.

### Data first, picture second

The most important decision comes before any 3D code. What is a plan? It is a short list of items, each with a kind, a place and a rotation. Everything on the screen follows from this list. The meshes are only a view of it.

```text
src/
  catalog.js       kinds of furniture with sizes
  plan.js          the rules: snapping, limits, overlap; no Three.js
  view.js          the scene: turns a plan into meshes
  main.js          connects pointer, buttons, plan and view
```

This separation has practical results. Saving is one line of JSON. Undo is a list of older plans. And the rules can be tested in milliseconds without a graphics card.

If the position lived only in `mesh.position`, you would have to read the state of the app out of the scene again, and each part of the program could change it.

### The rules

- All sizes are in centimeters as whole numbers. So there are no rounding errors when you compare edges.
- Items snap to a grid of 10 centimeters.
- They turn in steps of 90 degrees.
- They stay inside the room and do not overlap.

```javascript
export const catalog = {
  bed: { width: 160, depth: 200, height: 50, color: "#8fa8c8" },
  desk: { width: 120, depth: 60, height: 74, color: "#b98d5f" },
  chair: { width: 50, depth: 50, height: 90, color: "#6b8f71" },
};

export function footprint({ kind, x, z, turns }) {
  const { width, depth } = catalog[kind];
  const [w, d] = turns % 2 === 0 ? [width, depth] : [depth, width];
  return { left: x - w / 2, right: x + w / 2, back: z - d / 2, front: z + d / 2 };
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function snap(item, room, grid = 10) {
  const { left, right, back, front } = footprint({ ...item, x: 0, z: 0 });
  const round = (value) => Math.round(value / grid) * grid;
  return {
    ...item,
    x: clamp(round(item.x), -room.width / 2 - left, room.width / 2 - right),
    z: clamp(round(item.z), -room.depth / 2 - back, room.depth / 2 - front),
  };
}

export function overlaps(a, b) {
  const p = footprint(a);
  const q = footprint(b);
  return p.left < q.right && q.left < p.right &&
    p.back < q.front && q.back < p.front;
}

export function isFree(plan, item) {
  return plan.items.every((o) => o.id === item.id || !overlaps(o, item));
}

const room = { width: 400, depth: 300 };
const bed = snap({ id: 1, kind: "bed", x: -190, z: -23, turns: 0 }, room);
console.log(bed.x, bed.z);
const desk = { id: 2, kind: "desk", x: 40, z: -20, turns: 0 };
console.log(isFree({ items: [bed] }, desk));
console.log(isFree({ items: [bed] }, { ...desk, x: 10 }));
console.log(snap({ ...desk, x: 999, turns: 1 }, room).x);
```

Output:
```text
-120 -20
true
false
170
```

Check the numbers by hand. The room reaches from -200 to 200. The bed is 160 wide, so its center can be at -120 at most. The desk at x = 40 reaches from -20 to 100, and the right edge of the bed is at -40, so there is room. At x = 10 the desk begins at -50 and cuts into the bed. A turned desk is 60 wide, so its center can go up to 170.

Two boxes overlap if they overlap on **both** axes. The test uses `<` and not `<=`, so furniture may touch.

Why does `snap` limit the center and not the edges? Because the center is what we store. The function first asks for the footprint of the item at the origin. This tells how far its edges are from the center, with the rotation already included. The limit for the center is then the wall minus this distance. So one function handles turned and unturned items.

### Changing the plan

Every change makes a new plan and leaves the old one as it is. So undo is simple.

```javascript
export function createStore(plan, listener) {
  const past = [];
  const set = (next) => {
    plan = next;
    listener(plan);
  };
  return {
    get: () => plan,
    change(next) {
      past.push(plan);
      if (past.length > 50) past.shift();
      set(next);
    },
    undo() {
      if (past.length > 0) set(past.pop());
    },
  };
}

const log = [];
const store = createStore({ items: [] }, (p) => log.push(p.items.length));
store.change({ items: ["bed"] });
store.change({ items: ["bed", "desk"] });
store.undo();
store.undo();
store.undo();
console.log(log.join(" "));
```

Output:
```text
1 2 1 0
```

The third undo finds nothing and does nothing. The limit of 50 keeps the memory small.

### Sharing as a link

The plan is small enough for the address. Never trust what comes back, since anybody can edit a link.

```javascript
export function readPlan(text, catalog, room) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(data?.items) || data.items.length > 100) return null;
  const items = [];
  for (const [index, raw] of data.items.entries()) {
    const { kind, x, z, turns } = raw ?? {};
    if (!Object.hasOwn(catalog, kind)) return null;
    if (![x, z, turns].every(Number.isInteger)) return null;
    items.push(snap({ id: index + 1, kind, x, z, turns: turns & 3 }, room));
  }
  return { items };
}
```

Write it with `location.hash = encodeURIComponent(JSON.stringify(plan))`. The function builds new objects from known fields only. `Object.hasOwn` refuses names such as `constructor`, which exist on every object. `turns & 3` keeps the last two bits, so the result is always 0 to 3.

### Exercise

Write `place(plan, kind, room)`. It adds a new item at the first free place, going through the grid from the back left corner. It returns `null` if nothing fits.

### Solution

```javascript
export function place(plan, kind, room) {
  const id = 1 + Math.max(0, ...plan.items.map((item) => item.id));
  for (let z = -room.depth / 2; z <= room.depth / 2; z += 10) {
    for (let x = -room.width / 2; x <= room.width / 2; x += 10) {
      const item = snap({ id, kind, x, z, turns: 0 }, room);
      if (isFree(plan, item)) return { items: [...plan.items, item] };
    }
  }
  return null;
}
```

`snap` pushes positions near the wall back inside, so the first place that is tried is the corner. For a room of 4 by 3 meters this tests at most about 1,300 places, which takes no noticeable time.

### Key points

- Keep the state as plain data, and let the scene be a view of it.
- Rules without Three.js are easy to test and to reuse on a server.
- Two boxes overlap only if they overlap on both axes.
- Check data from a link completely before you use it.

### Questions

Question: Why should the position of an object in an editor not live only in the mesh?
Answer: Then saving, undo and rules would have to read the scene, and any code could change the state unnoticed. With plain data as the source, the scene can be rebuilt at any time, changes go through one place and the rules can be tested without a canvas.

Question: How do you check if two rectangles overlap?
Answer: They overlap if each one begins before the other ends, on both axes. If one axis has a gap, they do not overlap. For turned rectangles that are not aligned to the axes, a more general test such as the separating axis method is needed.

Question: How would you add undo to a 3D editor?
Answer: Keep the state as immutable data and store the older versions in a list with a limit. Undo takes the last one and draws the scene from it. During a drag, store only the state before the drag, so that one undo returns the whole movement.

## Draw the room and make it interactive
The rules are done. Now the plan becomes visible, and the pointer changes it.

### The view

```javascript
// view.js
import * as THREE from 'three';
import { catalog } from './catalog.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const materials = new Map();

function materialFor(kind) {
  if (!materials.has(kind)) {
    const { color } = catalog[kind];
    materials.set(kind, new THREE.MeshStandardMaterial({ color }));
  }
  return materials.get(kind);
}

export function createPlanView(scene) {
  const meshes = new Map();

  function show(plan) {
    const wanted = new Set(plan.items.map((item) => item.id));
    for (const [id, mesh] of meshes) {
      if (wanted.has(id)) continue;
      mesh.removeFromParent();
      meshes.delete(id);
    }
    for (const item of plan.items) {
      const { width, depth, height } = catalog[item.kind];
      let mesh = meshes.get(item.id);
      if (!mesh) {
        mesh = new THREE.Mesh(box, materialFor(item.kind));
        mesh.scale.set(width / 100, height / 100, depth / 100);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.id = item.id;
        meshes.set(item.id, mesh);
        scene.add(mesh);
      }
      mesh.material = materialFor(item.kind);
      mesh.position.set(item.x / 100, height / 200, item.z / 100);
      mesh.rotation.y = (item.turns * Math.PI) / 2;
    }
  }

  return { show, objects: () => [...meshes.values()] };
}
```

`show` compares the plan with what exists. It removes what is gone, creates what is new and updates the rest. You can call it with any plan at any time, also after undo.

All boxes share one geometry of size 1 and get their size through `scale`. So there is nothing to dispose when an item goes away. The plan is in centimeters and the scene in meters, and the division by 100 happens only here. The center of a box is in its middle, so it must be raised by half its height to stand on the floor.

Later you can replace a box by a loaded model without touching any other file, and keep the box as an invisible shape for picking.

A `Map` from id to mesh is the heart of this file. It answers "which mesh belongs to this item" at once, and it needs no search through the scene.

### The surroundings

```javascript
// main.js, part 1
const { scene, camera, renderer, controls } = createStage(container);
const room = { width: 400, depth: 300 };

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(room.width / 100, room.depth / 100),
  new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor, new THREE.GridHelper(4, 40, '#999999', '#c5bba9'));

const view = createPlanView(scene);
const start = readPlan(decodeURIComponent(location.hash.slice(1)), catalog, room);
const store = createStore(start ?? { items: [] }, (plan) => {
  view.show(plan);
  requestRender();
});
view.show(store.get());
```

`createStage` holds the setup from the lessons on light and on the render loop: a camera with orbit controls, a sun with shadows, an environment map and `requestRender`, which draws on demand. Raise the grid by a millimeter, or it flickers against the floor. A link with broken percent signs makes `decodeURIComponent` throw, so wrap this line in a `try` in the real project.

### Dragging

```javascript
// main.js, part 2
const canvas = renderer.domElement;
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const point = new THREE.Vector3();
let drag = null;
let selected = null;

canvas.addEventListener('pointerdown', (event) => {
  const hit = pick(event, view.objects());
  selected = hit?.object.userData.id ?? null;
  if (!hit || !raycaster.ray.intersectPlane(ground, point)) return;
  const item = store.get().items.find((i) => i.id === selected);
  drag = {
    item,
    next: item,
    dx: item.x - point.x * 100,
    dz: item.z - point.z * 100,
  };
  controls.enabled = false;
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', (event) => {
  if (!drag) return;
  pick(event, []);
  if (!raycaster.ray.intersectPlane(ground, point)) return;
  const x = point.x * 100 + drag.dx;
  const z = point.z * 100 + drag.dz;
  drag.next = snap({ ...drag.item, x, z }, room);
  view.show(withItem(store.get(), drag.next));
  requestRender();
});

canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const plan = store.get();
  const { item, next } = drag;
  drag = null;
  controls.enabled = true;
  const moved = next.x !== item.x || next.z !== item.z;
  if (moved && isFree(plan, next)) store.change(withItem(plan, next));
  else {
    view.show(plan);
    requestRender();
  }
});

function withItem(plan, item) {
  return { items: plan.items.map((i) => (i.id === item.id ? item : i)) };
}
```

Follow one drag.

1. On press, the ray finds the item. `dx` and `dz` remember where the user grabbed it, so it does not jump. The orbit controls pause.
2. While moving, the ray is cut with the ground, the place is snapped, and the view shows a **temporary** plan. The store does not change.
3. On release, the rule `isFree` decides. If the place is taken, the view shows the old plan again. So one drag is one step for undo.

`setPointerCapture` makes sure that the canvas gets the release, even if the pointer has left it. Handle `pointercancel`, which phones send when the system takes over the touch, like a release without a change.

`OrbitControls` was created earlier, so it may receive the press first and begin a rotation. Register your `pointerdown` listener with the option `capture: true`, so that yours runs first.

### Buttons and keyboard

Dragging alone excludes people who use a keyboard. Give every action a normal button: select, move by 10 centimeters, turn, remove and undo. They all use the same rules.

```javascript
document.querySelector('#turn').addEventListener('click', () => {
  const plan = store.get();
  const item = plan.items.find((i) => i.id === selected);
  if (!item) return;
  const next = snap({ ...item, turns: (item.turns + 1) % 4 }, room);
  if (isFree(plan, next)) store.change(withItem(plan, next));
});
```

### Tests and release

- Test `plan.js` with many small cases: edges that touch, a turned item in a corner, a broken link.
- One test in a browser adds a desk with the button, reloads the page and expects the desk in the list.
- Before release, try touch on a real phone, and check that nothing is drawn while nothing moves.

### Exercise

While dragging, the item should be red if the present place is not free. The materials are shared by all items of a kind. How do you do it without coloring all desks?

### Solution

```javascript
const blocked = new THREE.MeshStandardMaterial({ color: '#cc3333' });

function markBlocked(id, isBlocked) {
  const mesh = view.objects().find((m) => m.userData.id === id);
  if (mesh && isBlocked) mesh.material = blocked;
}
```

Call it after `view.show` in the `pointermove` handler with `!isFree(store.get(), drag.next)`. It exchanges the material of one mesh and does not change the shared one. `show` sets the normal material for every item each time, so the red color disappears by itself on the next call. Color alone does not reach everybody, so also show a short text such as "No room here".

### Key points

- The view compares plan and scene, and creates, updates or removes meshes.
- During a drag, show a temporary plan, and store the result only on release.
- Convert units in one place.
- Every action also has a button, and all ways use the same rules.

### Questions

Question: Why does the program not write each pointer movement into the store?
Answer: Undo would then go back pixel by pixel, and invalid places would be stored for a moment. The view shows a temporary plan during the drag. On release, one change is stored if the place is allowed.

Question: What does setPointerCapture do?
Answer: It sends all further events of this pointer to the element, even when the pointer leaves it. Without it, a release outside the canvas would not arrive, and the object would stick to the pointer.

Question: How do you keep a 3D view and its data in step?
Answer: The data is the only source. A function takes the data and updates the scene: it removes objects that are gone, creates new ones by id and sets the values of the others. Input never changes meshes directly for good, but asks for a change of the data.
