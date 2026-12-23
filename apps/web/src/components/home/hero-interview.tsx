"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import figurine from "@/assets/interviewer-figurine.webp";

const QuillCanvas = dynamic(() => import("@/components/interview/quill-canvas"), { ssr: false });

/** One question, answer and score, shown the way an interview goes. */
export function HeroInterview() {
  return (
    <figure
      role="img"
      aria-label="Example: Quill, the robot interviewer, asks how to make a payment endpoint safe to call twice, a candidate answers, and the answer scores 86 out of 100 for technical reasoning."
      className="mx-auto w-full max-w-md sm:mx-0 lg:max-w-none"
    >
      <div aria-hidden="true">
        <div className="flex items-end gap-1 sm:gap-3">
          <div className="relative -ml-3 size-36 shrink-0 sm:size-44 lg:size-56">
            <QuillCanvas pose="answering" />
            <Image
              src={figurine}
              alt=""
              width={288}
              height={288}
              unoptimized
              className="pointer-events-none relative size-full object-contain peer-data-[quill-renderer=webgl]:invisible"
            />
          </div>
          <p className="mb-8 min-w-0 rounded-2xl rounded-bl-sm bg-white p-4 text-base leading-snug font-medium text-slate-950 lg:mb-16 lg:p-5 lg:text-lg">
            How would you make a payment endpoint safe to call twice?
          </p>
        </div>
        <p className="ml-auto w-[88%] rounded-2xl rounded-br-sm bg-blue-200 p-4 text-base leading-snug text-slate-950 lg:p-5 lg:text-lg">
          I’d save a key with the first request. A second call with that key gets the first result back.
        </p>
        <div className="mt-4 rounded-2xl bg-white/12 p-4 lg:p-5">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-base font-medium">Technical reasoning</span>
            <span className="text-2xl font-bold tabular-nums">86</span>
          </div>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white/20">
            <span className="block h-full w-[86%] rounded-full bg-blue-200" />
          </span>
          <p className="mt-3 text-sm leading-relaxed text-white/90 lg:text-base">Next time, say how long you keep the key and why.</p>
        </div>
      </div>
    </figure>
  );
}
