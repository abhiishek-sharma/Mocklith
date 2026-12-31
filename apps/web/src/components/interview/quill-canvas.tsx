"use client";

import { useEffect, useRef, useState } from "react";
import {
  DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import { readBrandColor } from "@/lib/theme";
import { buildQuill } from "./quill-model";
import type { MotionValue } from "framer-motion";
import type { QuillPose } from "./quill-pose";

export default function QuillCanvas({ pose, lookX, lookY }: {
  pose: QuillPose;
  lookX: MotionValue<number>;
  lookY: MotionValue<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseRef = useRef(pose);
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
    const key = new DirectionalLight(0xfff9f4, 2.35);
    key.position.set(-3, 5, 5);
    const rim = new DirectionalLight(0xfff4d9, 1.22);
    rim.position.set(3, 2, -3);
    const rig = buildQuill(readBrandColor());
    scene.add(new HemisphereLight(0xfffdf8, 0x918f85, 1.64), key, rim, rig.model);

    const camera = new OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0.1, 24);
    camera.position.set(.10, .62, 5);
    camera.lookAt(0, .125, 0);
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
      const halfHeight = Math.max(1.53, 1.31 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      // Resizing clears the drawing buffer even for a paused/offscreen rig.
      if (painted) {
        painted = false;
        setReady(false);
      }
      renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio, 1.5), 2));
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
        reducedMotion.matches ? [0, 0, 0] : [lookX.get(), lookY.get(), 0],
        painted && !reducedMotion.matches,
        Math.min(.05, Math.max(0, time - lastFrame) / 1000),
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
  }, [lookX, lookY]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-quill-renderer={ready ? "webgl" : undefined}
      className={`peer absolute inset-0 h-full w-full ${ready ? "opacity-100" : "pointer-events-none opacity-0"}`}
    />
  );
}
