"use client";

import { useEffect, useRef, useState } from "react";
import {
  BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, Raycaster, Scene, Vector2, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { buildQuill } from "@/components/interview/quill-model";
import { readBrandColor } from "@/lib/theme";

const HEIGHTS = [0.55, 1.05, 1.55];
const WIDTH = 1.42;
const DEPTH = 1.5;
const QUILL_SCALE = 0.72;
const HOP_SECONDS = 0.7;

export interface StageProps {
  /** How much of each step is done, from 0 to 1. */
  filled: [number, number, number];
  /** The step Quill stands on. */
  standing: number;
  onPick?: (step: number) => void;
}

/** Quill climbs three steps. Each step fills with white as its lessons are done. */
export default function StageCanvas(props: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    latest.current = props;
  });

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
    const camera = new OrthographicCamera(-3, 3, 2, -2, 0.1, 40);
    camera.position.set(2.6, 3.4, 9);
    camera.lookAt(0, 1.28, 0);
    const key = new DirectionalLight(0xfff7ea, 2.5);
    key.position.set(-3, 7, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.02;
    scene.add(key, new HemisphereLight(0xffffff, 0x9fb2cc, 2));

    const open = new MeshStandardMaterial({ color: 0x5f86bd, roughness: 0.55 });
    const done = new MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.42 });
    const unit = new BoxGeometry(1, 1, 1);
    const world = new Group();
    scene.add(world);
    const steps = HEIGHTS.map((height, index) => {
      const group = new Group();
      group.position.x = (index - 1) * (WIDTH + 0.04);
      const block = new Mesh(new RoundedBoxGeometry(WIDTH, height, DEPTH, 3, 0.05), open);
      block.position.y = height / 2;
      const fill = new Mesh(unit, done);
      for (const mesh of [block, fill]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      group.add(block, fill);
      world.add(group);
      return { group, block, fill, height, shown: -1 };
    });

    const quill = buildQuill(readBrandColor());
    quill.model.scale.setScalar(QUILL_SCALE);
    quill.model.traverse((part) => { part.castShadow = true; });
    world.add(quill.model);
    const place = (step: number) => ({
      x: steps[step].group.position.x,
      y: HEIGHTS[step] + 1.18 * QUILL_SCALE,
    });

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let dirty = true;
    let painted = false;
    let lost = false;
    let lastFrame = 0;
    let standing = latest.current.standing;
    let from = place(standing);
    let hopStart = -Infinity;
    let turn = 0;
    let look: [number, number, number] = [0, 0, 0];

    function resize() {
      if (!canvas) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const aspect = width / height;
      const half = Math.max(1.98, 2.62 / aspect);
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      dirty = true;
    }

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const views = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    views.observe(canvas);
    resize();

    renderer.setAnimationLoop((time) => {
      if (lost || !visible || time - lastFrame < 30) return;
      const moving = !reducedMotion.matches;
      const { filled, standing: target } = latest.current;
      if (target !== standing) {
        from = place(standing);
        standing = target;
        hopStart = moving ? time : -Infinity;
        dirty = true;
      }
      for (const [index, step] of steps.entries()) {
        const goal = Math.max(0, Math.min(1, filled[index]));
        if (step.shown === goal) continue;
        step.shown = step.shown < 0 || !moving || Math.abs(goal - step.shown) < 0.005
          ? goal : step.shown + (goal - step.shown) * 0.12;
        const height = step.height * step.shown;
        step.fill.visible = height > 0.001;
        step.fill.scale.set(WIDTH + 0.012, Math.max(height, 0.001) + (goal === 1 && step.shown === 1 ? 0.008 : 0), DEPTH + 0.012);
        step.fill.position.y = step.fill.scale.y / 2;
        dirty = true;
      }
      if (!moving && !dirty) return;
      const hop = Math.min(1, (time - hopStart) / 1000 / HOP_SECONDS);
      const to = place(standing);
      const glide = hop * hop * (3 - 2 * hop);
      quill.model.position.set(
        from.x + (to.x - from.x) * glide,
        from.y + (to.y - from.y) * glide + (hop < 1 ? Math.sin(Math.PI * hop) * 0.7 : 0),
        0.12,
      );
      world.rotation.y = turn;
      const since = (time - hopStart) / 1000 - HOP_SECONDS;
      quill.animate(since > 0 && since < 1.2 ? "complete" : "ready", time / 1000, painted ? time / 1000 % 9 : 0, look, moving);
      renderer.render(scene, camera);
      dirty = false;
      lastFrame = time;
      if (!painted) {
        painted = true;
        setReady(true);
      }
    });

    let drag: { id: number; x: number; moved: boolean } | null = null;
    const raycaster = new Raycaster();
    const cursor = new Vector2();
    function down(event: PointerEvent) {
      if (event.isPrimary && event.button === 0) drag = { id: event.pointerId, x: event.clientX, moved: false };
    }
    function move(event: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      look = [2 * (event.clientX - rect.left) / rect.width - 1, 2 * (event.clientY - rect.top) / rect.height - 1, 0];
      if (!drag || drag.id !== event.pointerId || (!drag.moved && Math.abs(event.clientX - drag.x) < 6)) return;
      if (!drag.moved) canvas!.setPointerCapture(event.pointerId);
      drag.moved = true;
      turn = Math.max(-0.7, Math.min(0.5, turn + (event.clientX - drag.x) * 2.4 / rect.width));
      drag.x = event.clientX;
      dirty = true;
    }
    function up(event: PointerEvent) {
      const gesture = drag;
      drag = null;
      if (!gesture || gesture.moved || event.type !== "pointerup") return;
      const rect = canvas!.getBoundingClientRect();
      cursor.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
      raycaster.setFromCamera(cursor, camera);
      const [hit] = raycaster.intersectObjects(steps.map((step) => step.group), true);
      const index = hit ? steps.findIndex((step) => step.group === hit.object.parent) : -1;
      if (index >= 0) latest.current.onPick?.(index);
    }
    function contextLost(event: Event) {
      event.preventDefault();
      lost = true;
      painted = false;
      setReady(false);
    }
    function contextRestored() {
      lost = false;
      dirty = true;
    }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", contextRestored);

    return () => {
      renderer.setAnimationLoop(null);
      sizes.disconnect();
      views.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      quill.dispose();
      for (const step of steps) step.block.geometry.dispose();
      unit.dispose();
      open.dispose();
      done.dispose();
      key.shadow.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-stage-renderer={ready ? "webgl" : undefined}
      className={`peer absolute inset-0 h-full w-full cursor-grab touch-pan-y select-none ${ready ? "opacity-100" : "pointer-events-none opacity-0"}`}
    />
  );
}
