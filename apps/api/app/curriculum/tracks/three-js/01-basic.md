---
title: The basics
level: basic
---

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

### Key points

- The camera may be inside the cube, because both start at the center.

### Questions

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

### Key points

- The basic material ignores light, but the standard material shows only the light it receives.

### Questions

Question: You change a mesh from MeshBasicMaterial to MeshStandardMaterial and it turns black. Why?
Answer: The basic material ignores light, but the standard material shows only the light it receives. The scene has no light yet, so add a light or an environment map.
