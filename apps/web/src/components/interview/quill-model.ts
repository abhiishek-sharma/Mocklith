import {
  CanvasTexture, CatmullRomCurve3, CircleGeometry, Group, MathUtils, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SphereGeometry, TubeGeometry, Vector3,
} from "three";
import type { BufferGeometry, Material } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { QuillPose } from "./quill-pose";

type Point = [number, number, number];
const sides = [-1, 1] as const;

function feltTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#999";
  context.fillRect(0, 0, 128, 128);
  let seed = 7831;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (let index = 0; index < 4200; index++) {
    const x = random() * 128;
    const y = random() * 128;
    const level = Math.round(80 + random() * 150);
    context.strokeStyle = `rgb(${level} ${level} ${level})`;
    context.lineWidth = .45 + random() * .6;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + 1.5, y + 1, x + 2.4, y - 1.8 + random() * 3.6);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 3);
  return texture;
}

export function buildQuill(brandColor: string) {
  const fibers = feltTexture();
  const fabric = (color: number | string) => {
    const material = new MeshStandardMaterial({ color, roughness: .95, bumpMap: fibers, bumpScale: .06 });
    // Fine wool grain stays visible even when the fiber map is minified.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `
        #include <color_fragment>
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        diffuseColor.rgb *= .87 + .26 * grain;
      `);
    };
    return material;
  };
  const cream = fabric(0xe6ddca);
  const green = fabric(brandColor || 0x1c4532);
  const dark = fabric(0x454340);
  const stitches = new MeshStandardMaterial({ color: 0xb9aa86, roughness: .95 });
  const greenStitches = new MeshStandardMaterial({ color: 0x8c9069, roughness: .95 });
  const screen = new MeshPhysicalMaterial({ color: 0x19191a, roughness: .64, clearcoat: .18, clearcoatRoughness: .53 });
  const eyesMaterial = new MeshBasicMaterial({ color: 0xfffcf8 });
  const paper = fabric(0xfffdf7);
  const pencil = fabric(0xc79e4a);
  const shadowTexture = (() => {
    const element = document.createElement("canvas");
    element.width = element.height = 96;
    const context = element.getContext("2d")!;
    const fade = context.createRadialGradient(48, 48, 0, 48, 48, 46);
    fade.addColorStop(0, "#2c241b88");
    fade.addColorStop(.45, "#2c241b48");
    fade.addColorStop(1, "#2c241b00");
    context.fillStyle = fade;
    context.fillRect(0, 0, 96, 96);
    return new CanvasTexture(element);
  })();
  const shadowMaterial = new MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: .75 });
  const materials = [cream, green, dark, stitches, greenStitches, screen, eyesMaterial, paper, pencil, shadowMaterial];
  const sphere = new SphereGeometry(1, 24, 16);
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

  function panel(parent: Group, material: Material, position: Point, size: Point, radius: number) {
    return shape(parent, new RoundedBoxGeometry(...size, 4, radius), material, position);
  }

  function line(parent: Group, material: Material, points: Point[], radius: number) {
    const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    return shape(parent, new TubeGeometry(curve, 10, radius, 6, false), material, [0, 0, 0]);
  }

  function seam(parent: Group, material: Material, radiusX: number, radiusY: number, z: number, y = 0) {
    for (let index = 0; index < 32; index++) {
      const angle = index * Math.PI / 16;
      const x = Math.cos(angle);
      const height = Math.sin(angle);
      const dash = oval(parent, material, [radiusX * x, y + radiusY * height, z], [.034, .008, .009]);
      dash.rotation.z = Math.atan2(radiusY * x, -radiusX * height);
    }
  }

  // Rounded felt shells with continuous curvature across the visor and crown.
  function shell(parent: Group, material: Material, point: Point, radii: Point, power: number) {
    const geometry = new SphereGeometry(1, 56, 40);
    const positions = geometry.getAttribute("position");
    const curve = (n: number) => Math.sign(n) * Math.abs(n) ** power;
    for (let i = 0; i < positions.count; i++) {
      positions.setXYZ(i, curve(positions.getX(i)), curve(positions.getY(i)), curve(positions.getZ(i)));
    }
    geometry.computeVertexNormals();
    const mesh = shape(parent, geometry, material, point);
    mesh.scale.set(...radii);
    return mesh;
  }

  const model = new Group();
  const body = new Group();
  model.add(body);
  const shadow = shape(model, new CircleGeometry(1.03, 32), shadowMaterial, [0, -1.23, .18]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = .65;

  oval(body, cream, [0, -.59, 0], [.53, .64, .39]);
  oval(body, green, [0, -.34, .23], [.40, .26, .23]);
  oval(body, dark, [0, -.14, 0], [.29, .20, .25]);

  const head = new Group();
  head.position.set(0, .52, .045);
  body.add(head);
  shell(head, cream, [0, 0, 0], [1, .68, .63], .75);
  shell(head, green, [0, .594, -.035], [.61, .129, .46], .78);
  shell(head, stitches, [0, -.014, .423], [.805, .512, .246], .64);
  shell(head, screen, [0, -.014, .46], [.78, .488, .234], .64);

  for (const side of sides) {
    oval(head, green, [side * .972, -.055, .01], [.118, .293, .30]);
    oval(head, cream, [side * .62, .558, .17], [.169, .076, .17]).rotation.z = -side * .35;
    line(head, dark, [[side * .62, .55, .17], [side * .69, .66, .16], [side * .77, .82, .14]], .058);
    oval(head, green, [side * .77, .834, .14], [.115, .118, .115]);
  }
  // Saddle stitches follow the edge of the face plate.
  for (let i = 0; i < 54; i++) {
    const angle = i * Math.PI / 27;
    const x = Math.cos(angle), y = Math.sin(angle);
    const stitch = oval(head, stitches, [
      .845 * Math.sign(x) * Math.abs(x) ** .68,
      .548 * Math.sign(y) * Math.abs(y) ** .68,
      .515 - .044 * x * x,
    ], [.021, .009, .009]);
    stitch.rotation.z = Math.atan2(.55 * x, -.845 * y);
  }
  const face = new Group();
  face.position.z = .694;
  head.add(face);

  const straightEyes = sides.map((side) => oval(face, eyesMaterial, [side * .31, .065, 0], [.102, .135, .032]));
  const happyEyes = sides.map((side) => {
    const x = side * .31;
    return line(face, eyesMaterial, [[x - .105, .047, 0], [x - .055, .12, .025], [x + .025, .13, .024], [x + .099, .074, .01]], .026);
  });
  const pupil = oval(face, screen, [-.298, .057, .034], [.044, .071, .016]);
  const brows = sides.map((side) => {
    const x = side * .31;
    return line(face, eyesMaterial, [[x - .085, .26, 0], [x, .304, .017], [x + .089, .277, .005]], .017);
  });
  line(face, eyesMaterial, [[-.15, -.139, .006], [-.055, -.188, .025], [.067, -.179, .024], [.173, -.108, .002]], .024);

  const legs = sides.map((side) => {
    const leg = new Group();
    leg.position.set(side * .29, -.81, .01);
    body.add(leg);
    oval(leg, cream, [side * .045, -.16, .12], [.30, .23, .32]);
    oval(leg, green, [side * .03, -.232, .29], [.245, .17, .239]);
    oval(leg, dark, [side * .03, -.23, .46], [.17, .122, .093]);
    seam(leg, greenStitches, .175, .105, .528, -.227);
    return leg;
  });

  const arms = sides.map((side) => {
    const shoulder = new Group();
    shoulder.position.set(side * .47, -.30, .05);
    body.add(shoulder);
    oval(shoulder, cream, [0, -.12, .08], [.175, .22, .19]);
    const elbow = new Group();
    elbow.position.set(0, -.225, .15);
    shoulder.add(elbow);
    oval(elbow, dark, [0, 0, 0], [.11, .11, .12]);
    oval(elbow, cream, [0, -.13, .06], [.16, .19, .168]);
    oval(elbow, green, [0, -.223, .106], [.135, .092, .133]);
    const mitt = new Group();
    mitt.position.set(0, -.30, .142);
    elbow.add(mitt);
    oval(mitt, cream, [0, -.015, 0], [.14, .128, .123]);
    oval(mitt, cream, [side * -.095, .018, .045], [.073, .091, .068]);
    return { shoulder, elbow, mitt };
  });

  // Contact points live in the camera frame so a head turn never moves the card.
  const grip = new Group();
  const presentation = new Group();
  model.add(grip, presentation);
  function glove(parent: Group, point: Point, angle: number, pale = false) {
    const palm = new Group();
    parent.add(palm);
    palm.position.set(...point);
    palm.rotation.z = angle;
    const cloth = pale ? cream : dark;
    oval(palm, cloth, [0, .045, -.035], [.19, .11, .115]);
    for (const i of [-1, 0, 1]) {
      oval(palm, cloth, [i * .095, i === 0 ? -.028 : .002, .042], [.063, .097, .09]);
    }
  }
  function sleeve(parent: Group, point: Point, angle: number) {
    const arm = new Group();
    parent.add(arm);
    arm.position.set(...point);
    arm.rotation.z = angle;
    oval(arm, cream, [-.19, .17, -.18], [.19, .23, .22]);
    oval(arm, dark, [-.19, .02, -.09], [.17, .166, .16]);
    oval(arm, cream, [.015, 0, 0], [.25, .175, .19]);
    oval(arm, green, [-.054, 0, .012], [.042, .18, .194]);
    glove(arm, [.24, -.005, .08], Math.PI / 2);
  }
  oval(grip, dark, [.005, .012, .095], [.338, .16, .315]).rotation.z = .49;
  oval(grip, cream, [.07, -.121, .115], [.42, .46, .23]).rotation.z = .57;
  oval(grip, green, [.181, -.078, .321], [.276, .18, .11]).rotation.z = .57;
  oval(presentation, dark, [-.05, -.04, .146], [.295, .21, .23]);
  oval(presentation, cream, [-.01, -.215, .1], [.4, .39, .25]);
  sleeve(grip, [-.045, -.335, .58], .12);
  glove(grip, [1.083, .748, .55], -.12, true);
  sleeve(presentation, [-.052, -.195, .65], .38);
  glove(presentation, [1.108, .155, .83], -1.64);
  const clipboard = new Group();
  model.add(clipboard);
  panel(clipboard, paper, [0, 0, 0], [.73, .99, .08], .04);
  panel(clipboard, dark, [-.17, .265, .047], [.19, .18, .017], .008);
  oval(clipboard, paper, [-.17, .293, .069], [.04, .04, .012]);
  oval(clipboard, paper, [-.17, .206, .069], [.07, .052, .012]);
  for (const index of [0,1]) {
    panel(clipboard, pencil, [.135, .30 - index * .07, .047], [.185, .024, .01], .005);
  }
  for (const [index, width] of [.43, .55, .51, .54, .32].entries()) {
    panel(clipboard, stitches, [-.27 + width / 2, .07 - index * .102, .048], [width, .038, .012], .006);
  }
  const pen = oval(arms[1].mitt, pencil, [0, -.045, .14], [.028, .22, .033]);
  pen.rotation.z = .57;

  function animate(pose: QuillPose, time: number, elapsed: number, pointer: Point, motion: boolean, delta: number) {
    const peek = pose === "peeking";
    const presenting = pose === "presenting";
    const thinking = pose === "thinking";
    const checkpoint = pose === "checkpoint";
    const celebrating = pose === "celebrating";
    const encouraging = pose === "encouraging";
    const greeting = pose === "greeting";
    const jump = celebrating && motion && elapsed < .95 ? Math.sin(Math.PI * elapsed / .95) ** 2 : 0;
    const wave = (greeting || checkpoint || celebrating) && motion ? Math.sin(time * 9) * .13 : 0;
    const nod = encouraging && motion ? Math.sin(time * 5) * .09 : 0;
    const blinkPhase = (time + 1.2) % 4.8;
    const blink = motion && blinkPhase < .18 ? Math.sin(blinkPhase * Math.PI / .18) : 0;
    const travel = motion ? MathUtils.clamp(delta * 12, .13, .8) : 1;
    const approach = (current: number, target: number) => MathUtils.lerp(current, target, travel);

    const pinned = peek || presenting;
    grip.visible = peek;
    presentation.visible = presenting;
    shadow.visible = !pinned;
    for (const arm of arms) arm.shoulder.visible = !pinned;
    for (const leg of legs) leg.visible = !pinned;
    body.position.y = approach(body.position.y, .21 * jump + (motion ? Math.sin(time * 1.9) * .014 : 0));
    body.position.x = approach(body.position.x, peek ? .27 : 0);
    body.scale.set(1 - jump * .055, 1 + jump * .10, 1 - jump * .035);
    body.rotation.z = approach(body.rotation.z, peek ? .57 : presenting ? .25 : nod * .2);
    body.rotation.y = approach(body.rotation.y, pinned ? .06 : 0);
    head.position.x = approach(head.position.x, peek ? -.055 : presenting ? -.075 : 0);
    head.position.y = approach(head.position.y, peek ? .764 : .52);
    head.scale.setScalar(approach(head.scale.x, pinned ? .795 : .96));
    head.rotation.x = approach(head.rotation.x, (thinking ? .25 : pinned ? .23 : .02) + pointer[1] * .22 + nod);
    head.rotation.y = approach(head.rotation.y, (thinking ? -.18 : pinned ? .24 : 0) + pointer[0] * .24);
    head.rotation.z = approach(head.rotation.z, peek ? -.22 : presenting ? -.015 : thinking ? .17 : encouraging ? -.09 : .03);
    face.position.x = pointer[0] * .027;
    face.position.y = -pointer[1] * .018;

    for (const [index, eye] of straightEyes.entries()) {
      eye.visible = !celebrating && !checkpoint && !presenting && (!(peek || greeting) || index === 0);
      eye.scale.y = .142 * (1 - blink * .93);
      happyEyes[index].visible = celebrating || checkpoint || presenting || ((peek || greeting) && index === 1);
      brows[index].visible = thinking;
    }
    pupil.visible = peek && blink < .25;

    const leftTarget = celebrating ? -2.65 : checkpoint ? -2.25 : -.35;
    const rightTarget = thinking ? 1.52 : greeting ? 2.35 : celebrating ? 2.68 : checkpoint ? 2.27 : .35;
    arms[0].shoulder.rotation.z = approach(arms[0].shoulder.rotation.z, leftTarget - wave);
    arms[1].shoulder.rotation.z = approach(arms[1].shoulder.rotation.z, rightTarget + wave);
    arms[0].shoulder.rotation.x = approach(arms[0].shoulder.rotation.x, -.30);
    arms[1].shoulder.rotation.x = approach(arms[1].shoulder.rotation.x, thinking ? -.56 : -.29);
    arms[0].elbow.rotation.x = approach(arms[0].elbow.rotation.x, -.50);
    arms[1].elbow.rotation.x = approach(arms[1].elbow.rotation.x, thinking ? -1.05 : -.43);
    arms[1].elbow.rotation.z = approach(arms[1].elbow.rotation.z, thinking ? 1.16 : .21);
    legs[0].rotation.z = approach(legs[0].rotation.z, celebrating ? -.15 - jump * .35 : -.18);
    legs[1].rotation.z = approach(legs[1].rotation.z, celebrating ? .15 + jump * .35 : .18);

    clipboard.visible = presenting || thinking || pose === "idle";
    clipboard.position.x = presenting ? .723 : -.01;
    clipboard.position.y = presenting ? .20 : -.64;
    clipboard.position.z = presenting ? .795 : .64;
    clipboard.rotation.set(presenting ? -.06 : .24, presenting ? .08 : -.10, presenting ? -.16 : .11);
    pen.visible = thinking;
    shadow.scale.set(1 - jump * .23, .65 - jump * .13, 1);
    shadowMaterial.opacity = .70 - jump * .31;
  }

  function dispose() {
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    fibers.dispose();
    shadowTexture.dispose();
  }

  return { model, animate, dispose };
}
