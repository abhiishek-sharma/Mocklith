"use client";

import { useEffect, useRef, useState } from "react";
import type { Rive, ViewModelInstanceNumber } from "@rive-app/canvas-lite";
import { QUILL_POSES, type QuillPose } from "./quill-pose";

export function useQuillState(requested: QuillPose, enabled: boolean) {
  const [active, setActive] = useState<QuillPose | null>(null);
  const context = useRef<ViewModelInstanceNumber | null>(null);
  const requestedRef = useRef(requested);

  useEffect(() => {
    requestedRef.current = requested;
    if (context.current) context.current.value = QUILL_POSES.indexOf(requested);
  }, [requested]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let player: Rive | undefined;

    void import("@rive-app/canvas-lite").then(({ Rive, RuntimeLoader }) => {
      if (disposed) return;
      RuntimeLoader.setWasmUrl(new URL("@rive-app/canvas-lite/rive.wasm", import.meta.url).href);
      RuntimeLoader.setWasmFallbackUrl(new URL("@rive-app/canvas-lite/rive_fallback.wasm", import.meta.url).href);
      player = new Rive({
        src: "/mascots/quill.riv",
        canvas: document.createElement("canvas"),
        artboard: "Quill",
        stateMachine: "Quill State Machine",
        autoBind: true,
        autoplay: true,
        enableSettling: true,
        onLoad: () => {
          if (disposed) return;
          const model = player?.viewModelInstance;
          const selection = model?.number("context");
          if (!model || !selection) return;
          for (const pose of QUILL_POSES) {
            const trigger = model.trigger(pose);
            trigger?.on(() => { if (!disposed) setActive(pose); });
          }
          context.current = selection;
          selection.value = QUILL_POSES.indexOf(requestedRef.current);
        },
      });
    }).catch(() => {
      // A runtime load failure leaves the procedural rig and the current pose usable.
    });

    return () => {
      disposed = true;
      context.current = null;
      player?.cleanup();
    };
  }, [enabled]);

  return { pose: active ?? requested, confirmed: active !== null };
}
