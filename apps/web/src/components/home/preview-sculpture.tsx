"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { readBrandColor } from "@/lib/theme";

export type PreviewKind = "feedback" | "plan" | "resume";

function createSculpture(kind: PreviewKind, scores: readonly number[]) {
  const model = new Group();
  const brand = readBrandColor();
  const porcelain = new MeshStandardMaterial({ color: 0xe4e3de, roughness: 0.52 });
  const sole = new MeshStandardMaterial({ color: 0x383b41, roughness: 0.63 });
  const ink = new MeshStandardMaterial({ color: 0x8b9098 });
  const groups = Array.from({ length: 3 }, () => new Group());
  const surfaces = groups.map((_, index) => new MeshStandardMaterial({
    color: kind === "resume" && index < 2 ? 0xf7f5ef : brand,
    emissive: brand,
    emissiveIntensity: 0,
    roughness: 0.44,
  }));
  const meshes: Mesh[] = [];

  function box(
    parent: Group, material: MeshStandardMaterial,
    width: number, height: number, depth: number,
    x: number, y: number, z: number, radius: number,
  ) {
    const mesh = new Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }

  box(model, porcelain, 3.43, 0.27, 1.55, 0, -0.135, 0, 0.065);
  box(model, sole, 3.35, 0.075, 1.47, 0, -0.30, 0, 0.03);
  model.add(...groups);

  if (kind === "resume") {
    for (const [index, x] of [-0.66, 0.32].entries()) {
      const sheet = groups[index];
      sheet.position.set(x, 0.79, index * 0.18 - 0.18);
      sheet.rotation.set(-0.09, index ? -0.13 : 0.12, index ? -0.11 : 0.16);
      box(sheet, surfaces[index], 1.02, 1.60, 0.085, 0, 0, 0, 0.036);
      for (const [row, width] of [0.64, 0.50, 0.62, 0.41].entries()) {
        box(sheet, row === 0 && index === 1 ? surfaces[2] : ink,
          width, 0.037, 0.016, -0.32 + width / 2, 0.43 - 0.19 * row, 0.053, 0.008);
      }
    }
    groups[2].position.set(0.98, 0.27, 0.56);
    groups[2].rotation.set(-0.20, -0.12, -0.10);
    box(groups[2], surfaces[2], 0.85, 0.47, 0.12, 0, 0, 0, 0.036);
    box(groups[2], porcelain, 0.47, 0.038, 0.020, 0, 0.04, 0.067, 0.008);
  } else {
    groups.forEach((group, index) => {
      const height = kind === "feedback" ? 2.1 * scores[index] / 100 : 0.49 + index * 0.47;
      box(group, surfaces[index], kind === "plan" ? 0.90 : 0.68,
        height, kind === "plan" ? 1.04 : 0.87, (index - 1) * 1.03, height / 2, -0.06, 0.055);
      if (kind === "plan") {
        box(group, porcelain, 0.50, 0.027, 0.11, (index - 1) * 1.03, height + 0.018, 0.08, 0.012);
      }
    });
  }

  return {
    model,
    groups,
    highlight(selected: number | null) {
      surfaces.forEach((material, index) => {
        material.emissiveIntensity = selected === index ? 0.52 : 0;
      });
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of [porcelain, sole, ink, ...surfaces]) material.dispose();
    },
  };
}

interface PreviewSculptureProps {
  kind: PreviewKind;
  scores: readonly number[];
  rotation: number;
  selected: number | null;
  onRotate: (degrees: number) => void;
  onSelect: (index: number) => void;
}

export default function PreviewSculpture({
  kind, scores, rotation, selected, onRotate, onSelect,
}: PreviewSculptureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<(() => void) | null>(null);
  const hitTestRef = useRef<((x: number, y: number) => number) | null>(null);
  const viewRef = useRef({ rotation, selected });
  const pointer = useRef<{ id: number; x: number; startX: number; dragged: boolean } | null>(null);
  const [ready, setReady] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    viewRef.current = { rotation, selected };
    drawRef.current?.();
  }, [rotation, selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: WebGLRenderer;
    try {
      const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
      if (!context) return;
      renderer = new WebGLRenderer({ canvas, context, alpha: true });
    } catch {
      return;
    }

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const scene = new Scene();
    const camera = new OrthographicCamera(-2.5, 2.5, 1.5, -1.5, 0.1, 30);
    camera.position.set(3.2, 3.6, 7.3);
    camera.lookAt(0, 0.79, 0);

    const key = new DirectionalLight(0xffffff, 2.35);
    key.position.set(-2.8, 7, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(768, 768);
    key.shadow.normalBias = 0.018;
    scene.add(key, new HemisphereLight(0xffffff, 0xb0b0b0, 2));

    const sculpture = createSculpture(kind, scores);
    const contact = new ShadowMaterial({ opacity: 0.12 });
    const floor = new Mesh(new PlaneGeometry(14, 14), contact);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.34;
    floor.receiveShadow = true;
    scene.add(floor, sculpture.model);

    let lost = false;
    function draw() {
      if (lost) return;
      sculpture.model.rotation.y = viewRef.current.rotation * Math.PI / 180;
      sculpture.highlight(viewRef.current.selected);
      renderer.render(scene, camera);
    }

    function resize() {
      if (lost || !canvas) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const aspect = width / height;
      const halfHeight = Math.max(1.53, 2.30 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      draw();
      setReady(true);
    }

    const raycaster = new Raycaster();
    const cursor = new Vector2();
    hitTestRef.current = (x, y) => {
      if (lost) return -1;
      const rect = canvas.getBoundingClientRect();
      cursor.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
      raycaster.setFromCamera(cursor, camera);
      const [hit] = raycaster.intersectObjects(sculpture.groups, true);
      return hit ? sculpture.groups.findIndex((group) => group === hit.object.parent) : -1;
    };
    drawRef.current = draw;

    function contextLost(event: Event) {
      event.preventDefault();
      lost = true;
      setReady(false);
    }

    function contextRestored() {
      lost = false;
      resize();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", contextRestored);
    resize();

    return () => {
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      drawRef.current = null;
      hitTestRef.current = null;
      sculpture.dispose();
      floor.geometry.dispose();
      contact.dispose();
      key.shadow.dispose();
      renderer.dispose();
    };
  }, [kind, scores]);

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    pointer.current = { id: event.pointerId, x: event.clientX, startX: event.clientX, dragged: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const gesture = pointer.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!gesture.dragged && Math.abs(event.clientX - gesture.startX) < 5) return;
    gesture.dragged = true;
    onRotate((event.clientX - gesture.x) * 360 / event.currentTarget.clientWidth);
    gesture.x = event.clientX;
  }

  function endGesture(event: PointerEvent<HTMLCanvasElement>, pick: boolean) {
    const gesture = pointer.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    pointer.current = null;
    setDragging(false);
    if (!pick || gesture.dragged) return;
    const index = hitTestRef.current?.(event.clientX, event.clientY) ?? -1;
    if (index >= 0) onSelect(index);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    let delta: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        delta = -30;
        break;
      case "ArrowRight":
      case "ArrowUp":
        delta = 30;
        break;
      case "Home":
        delta = -rotation;
        break;
      case "End":
        delta = 359 - rotation;
        break;
      default:
        return;
    }
    event.preventDefault();
    onRotate(delta);
  }

  return (
    <canvas
      ref={canvasRef}
      data-score-renderer={ready ? "webgl" : undefined}
      role="slider"
      aria-label="3D model rotation"
      aria-hidden={!ready}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={Math.floor(rotation)}
      aria-valuetext={`${Math.floor(rotation)} degrees`}
      tabIndex={ready ? 0 : -1}
      className={`peer absolute inset-0 h-full w-full touch-pan-y select-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-brand ${ready ? "opacity-100" : "pointer-events-none opacity-0"} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endGesture(event, true)}
      onPointerCancel={(event) => endGesture(event, false)}
      onLostPointerCapture={(event) => endGesture(event, false)}
    />
  );
}
