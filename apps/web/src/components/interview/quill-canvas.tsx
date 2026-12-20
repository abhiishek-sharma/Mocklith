"use client";

import { useEffect, useRef, useState } from "react";
import {
  DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import { readBrandColor } from "@/lib/theme";
import { buildQuill } from "./quill-model";
import type { QuillPose } from "./quill-model";

export default function QuillCanvas({ pose }: { pose: QuillPose }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseRef = useRef(pose);
  const pointer = useRef<[number, number, number]>([0, 0, 0]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);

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

    const scene = new Scene();
    const key = new DirectionalLight(0xfff7ea, 2.6);
    key.position.set(-3, 5, 5);
    const rim = new DirectionalLight(0xffffff, 1.65);
    rim.position.set(3, 2, -3);
    const rig = buildQuill(readBrandColor());
    scene.add(new HemisphereLight(0xf5f5f5, 0x737373, 2.0), key, rim, rig.model);

    const camera = new OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0.1, 24);
    camera.position.set(0.38, 0.94, 5);
    camera.lookAt(0, 0.14, 0);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let visible = true;
    let dirty = true;
    let painted = false;
    let lost = false;
    let lastFrame = 0;
    let currentPose = poseRef.current;
    let poseStart = performance.now();

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const aspect = width / height;
      camera.left = -1.6 * aspect;
      camera.right = 1.6 * aspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      dirty = true;
    };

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

    function preferenceChanged() {
      dirty = true;
    }

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    visibilityObserver.observe(canvas);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", contextRestored);
    reducedMotion.addEventListener("change", preferenceChanged);
    resize();

    renderer.setAnimationLoop((time) => {
      if (lost || !visible || time - lastFrame < 30) return;
      if (currentPose !== poseRef.current) {
        currentPose = poseRef.current;
        poseStart = time;
        dirty = true;
      }
      if (reducedMotion.matches && !dirty) return;
      rig.animate(
        currentPose,
        time / 1000,
        Math.max(0, time - poseStart) / 1000,
        pointer.current,
        !reducedMotion.matches,
      );
      renderer.render(scene, camera);
      dirty = false;
      lastFrame = time;
      if (!painted) {
        painted = true;
        setReady(true);
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      sizeObserver.disconnect();
      visibilityObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      reducedMotion.removeEventListener("change", preferenceChanged);
      rig.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-quill-renderer={ready ? "webgl" : undefined}
      className={`peer absolute inset-0 h-full w-full ${ready ? "opacity-100" : "pointer-events-none opacity-0"}`}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        pointer.current = [
          2 * (event.clientX - rect.left) / rect.width - 1,
          2 * (event.clientY - rect.top) / rect.height - 1,
          0,
        ];
      }}
      onPointerLeave={() => { pointer.current = [0, 0, 0]; }}
    />
  );
}
