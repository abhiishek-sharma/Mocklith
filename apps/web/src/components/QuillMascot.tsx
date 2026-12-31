"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { SparkAccent } from "@/components/SparkAccent";
import { useQuillState } from "@/components/interview/use-quill-state";
import type { QuillPose } from "@/components/interview/quill-pose";
import { cn } from "@/lib/utils";

const QuillCanvas = dynamic(() => import("@/components/interview/quill-canvas"), { ssr: false });
const spring = { stiffness: 260, damping: 24, mass: .65 };

export type QuillMood = "idle" | "greeting" | "thinking" | "celebrating" | "encouraging";

export function QuillMascot({
  mood = "idle", scene, message, className, priority = false,
}: {
  mood?: QuillMood;
  scene?: "hero" | "resume" | "learning";
  message?: string;
  className?: string;
  priority?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const mount = useRef<HTMLDivElement>(null);
  const [inRange, setInRange] = useState(priority);
  const [reacting, setReacting] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const lookX = useSpring(x, spring);
  const lookY = useSpring(y, spring);
  const requested: QuillPose = mood === "thinking" || mood === "celebrating" ? mood
    : reacting ? "greeting"
      : scene === "hero" ? "peeking" : scene === "resume" ? "presenting" : scene === "learning" ? "checkpoint" : mood;
  const { pose, confirmed } = useQuillState(requested, inRange);
  const illustrated = pose === "peeking" || pose === "presenting";
  const reacts = pose === "celebrating" || pose === "greeting" || pose === "peeking" || pose === "checkpoint";

  useEffect(() => {
    if (inRange || !mount.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setInRange(true);
    }, { rootMargin: "70px" });
    observer.observe(mount.current);
    return () => observer.disconnect();
  }, [inRange]);

  useEffect(() => {
    if (!reacting) return;
    const timer = window.setTimeout(() => setReacting(false), 1700);
    return () => window.clearTimeout(timer);
  }, [reacting]);

  return (
    <div ref={mount} className={cn("flex items-center gap-3", className)}>
      <button type="button" aria-label="Wave to Quill" disabled={mood === "thinking" || mood === "celebrating"} onClick={() => setReacting(true)}
        data-quill-state={pose} data-quill-controller={confirmed ? "rive" : undefined}
        className="relative aspect-[.84] w-[var(--quill-width,4.5rem)] shrink-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        onPointerMove={(event) => {
          if (reduceMotion || event.pointerType === "touch") return;
          const bounds = event.currentTarget.getBoundingClientRect();
          x.set(Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1)));
          y.set(Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1)));
        }}
        onPointerLeave={() => { x.set(0); y.set(0); }}>
        {inRange && <QuillCanvas pose={pose} lookX={lookX} lookY={lookY} />}
        <Image src={illustrated ? `/mascots/${pose}.webp` : "/mascots/felt-bot.png"} alt=""
          unoptimized={illustrated} width={illustrated ? 592 : 440} height={illustrated ? 704 : 663}
          priority={priority} sizes="(max-width: 739px) 110px, 240px"
          className="pointer-events-none absolute inset-0 mx-auto size-full object-contain peer-data-[quill-renderer=webgl]:invisible" />
        {reacts && <SparkAccent className="pointer-events-none absolute top-[12%] -left-[4%] w-[19%] text-brand" />}
      </button>
      {message && (
        <p className="relative min-w-0 max-w-[30ch] rounded-2xl border border-edge bg-surface px-3 py-2 text-sm leading-snug text-ink shadow-tactile before:absolute before:top-1/2 before:-left-1.5 before:size-2.5 before:-translate-y-1/2 before:rotate-45 before:border-b before:border-l before:border-edge before:bg-surface" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}
