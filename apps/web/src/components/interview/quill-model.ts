import {
  CatmullRomCurve3,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, Material } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type QuillPose = "ready" | "thinking" | "answering" | "complete" | "resting";

type Point = [number, number, number];

export function buildQuill(brandColor: string) {
  const ceramic = new MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.31 });
  const blue = new MeshStandardMaterial({ color: brandColor, roughness: 0.30 });
  const joint = new MeshStandardMaterial({ color: 0x414141, roughness: 0.58 });
  const screen = new MeshStandardMaterial({ color: 0x171717, roughness: 0.26 });
  const graphite = new MeshStandardMaterial({ color: 0x3b3b3b, roughness: 0.61 });
  const silver = new MeshStandardMaterial({ color: 0xc1c1c1, metalness: 0.35, roughness: 0.32 });
  const glow = new MeshBasicMaterial({ color: 0xf5f5f5 });
  const shadowMaterial = new MeshBasicMaterial({
    color: 0x626262, transparent: true, opacity: 0.14, depthWrite: false,
  });
  const sphere = new SphereGeometry(1, 24, 16);
  const materials = [ceramic, blue, joint, screen, graphite, silver, glow, shadowMaterial];
  const geometries = new Set<BufferGeometry>();

  function shape(parent: Group, geometry: BufferGeometry, material: Material, position: Point) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    parent.add(mesh);
    geometries.add(geometry);
    return mesh;
  }

  function oval(parent: Group, material: Material, position: Point, radii: Point) {
    const mesh = shape(parent, sphere, material, position);
    mesh.scale.set(...radii);
    return mesh;
  }

  function panel(
    parent: Group, material: Material, position: Point, size: Point, radius: number,
  ) {
    return shape(parent, new RoundedBoxGeometry(...size, 3, radius), material, position);
  }

  function line(parent: Group, material: Material, points: Point[], radius: number) {
    const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    return shape(parent, new TubeGeometry(curve, 12, radius, 8, false), material, [0, 0, 0]);
  }

  const model = new Group();
  const shadow = shape(model, new CircleGeometry(0.91, 36), shadowMaterial, [0, -1.18, 0.15]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = 0.60;

  oval(model, ceramic, [0, -0.56, 0], [0.58, 0.59, 0.38]);
  oval(model, blue, [0, -0.29, 0.22], [0.43, 0.21, 0.22]);
  oval(model, joint, [0, -0.12, 0], [0.30, 0.18, 0.27]);

  for (const side of [-1, 1]) {
    oval(model, ceramic, [side * 0.35, -0.95, 0.22], [0.39, 0.23, 0.35]).rotation.z = side * 0.22;
    oval(model, blue, [side * 0.34, -0.99, 0.43], [0.23, 0.18, 0.22]);
    oval(model, joint, [side * 0.34, -0.99, 0.54], [0.18, 0.15, 0.15]);
  }

  const head = new Group();
  head.position.set(0, 0.53, 0.03);
  model.add(head);
  panel(head, ceramic, [0, 0, 0], [1.86, 1.24, 0.90], 0.30);
  panel(head, blue, [0, 0.57, 0.08], [0.71, 0.14, 0.58], 0.07);
  panel(head, screen, [0, 0.01, 0.42], [1.53, 0.94, 0.20], 0.10);
  for (const side of [-1, 1]) {
    oval(head, blue, [side * 0.88, -0.02, 0.01], [0.11, 0.31, 0.31]);
  }
  line(head, joint, [[-0.58, 0.51, 0], [-0.66, 0.69, 0], [-0.73, 0.79, 0]], 0.048);
  oval(head, blue, [-0.73, 0.80, 0], [0.105, 0.105, 0.105]);

  const eyes = [-0.33, 0.30].map((x) =>
    panel(head, glow, [x, 0.07, 0.53], [0.15, 0.28, 0.065], 0.032),
  );
  line(head, glow, [[0.19, 0.28, 0.55], [0.30, 0.34, 0.55], [0.42, 0.30, 0.55]], 0.022);
  line(head, glow, [[-0.12, -0.20, 0.55], [0.02, -0.23, 0.55], [0.15, -0.16, 0.55]], 0.025);

  const clipboard = new Group();
  clipboard.position.set(-0.03, -0.63, 0.53);
  clipboard.rotation.set(0.18, -0.08, 0.12);
  model.add(clipboard);
  panel(clipboard, graphite, [0, 0, 0], [0.61, 0.72, 0.11], 0.05);
  panel(clipboard, silver, [0, 0.32, 0.07], [0.25, 0.10, 0.08], 0.035);

  const arms = [-1, 1].map((side) => {
    const arm = new Group();
    arm.position.set(side * 0.49, -0.36, 0.10);
    model.add(arm);
    oval(arm, ceramic, [side * 0.07, -0.12, 0.13], [0.17, 0.19, 0.19]);
    oval(arm, joint, [side * 0.06, -0.23, 0.26], [0.11, 0.11, 0.11]);
    oval(arm, ceramic, [-side * 0.06, -0.31, 0.38], [0.18, 0.13, 0.16]).rotation.z = side * 0.36;
    oval(arm, joint, [-side * 0.19, -0.33, 0.49], [0.11, 0.10, 0.07]);
    return arm;
  });
  const rightArm = arms[1];

  function animate(pose: QuillPose, time: number, elapsed: number, pointer: Point, motion: boolean) {
    const thinking = pose === "thinking";
    const completing = pose === "complete";
    const wave = pose === "ready" && elapsed < 1.65
      ? Math.sin(Math.PI * elapsed / 1.65) ** 2
      : 0;
    const nod = completing && elapsed < 0.95 ? Math.sin(Math.PI * elapsed / 0.95) ** 2 : 0;
    const blinkPhase = (time + 1.6) % 4.2;
    const blink = blinkPhase < 0.18 ? Math.sin(Math.PI * blinkPhase / 0.18) : 0;
    const hoverTilt = motion ? pointer[0] * 0.09 : 0;

    head.rotation.set(
      (thinking ? 0.22 : 0.02) + (motion ? nod * 0.33 - pointer[1] * 0.08 : 0),
      (thinking ? -0.11 : 0.04) + (motion ? pointer[0] * 0.27 : 0),
      (thinking ? 0.18 : 0.09) + hoverTilt + (motion ? Math.sin(time * 2) * 0.025 : 0),
    );
    for (const eye of eyes) eye.scale.y = motion ? 1 - blink * 0.94 : 1;
    rightArm.rotation.z = motion
      ? wave * (2.22 + Math.sin(elapsed * 17) * 0.24) + (thinking ? Math.sin(time * 9) * 0.09 : 0)
      : 0;
    rightArm.rotation.x = motion && thinking ? Math.sin(time * 9) * 0.09 : 0;
  }

  function dispose() {
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }

  return { model, animate, dispose };
}
