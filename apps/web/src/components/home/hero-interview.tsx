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
      className="w-full mt-4 rounded-3xl bg-white px-4 pt-3 pb-4 text-slate-950 sm:mt-0 sm:max-w-md sm:rounded-none sm:bg-transparent sm:p-0 lg:max-w-none"
    >
      <div aria-hidden="true">
        <div className="flex items-center gap-1.5 sm:items-end sm:gap-3">
          <div className="relative -mt-10 -mb-1 -ml-2 size-28 shrink-0 sm:my-0 sm:-ml-3 sm:size-44 lg:size-56">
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
          <p className="min-w-0 text-[1.0625rem] leading-snug font-semibold text-balance sm:mb-8 sm:rounded-2xl sm:rounded-bl-sm sm:bg-white sm:p-4 sm:text-base sm:font-medium sm:text-wrap lg:mb-16 lg:p-5 lg:text-lg">
            How would you make a payment endpoint safe to call twice?
          </p>
        </div>
        <p className="mt-2 rounded-2xl bg-blue-100 px-3.5 py-3 text-[0.9375rem] leading-snug sm:mt-0 sm:ml-auto sm:w-[88%] sm:rounded-br-sm sm:bg-blue-200 sm:p-4 sm:text-base lg:p-5 lg:text-lg">
          I’d save a key with the first request. A second call with that key gets the first result back.
        </p>
        <div className="mt-3 sm:mt-4 sm:rounded-2xl sm:bg-white/12 sm:p-4 sm:text-white lg:p-5">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[0.9375rem] font-medium sm:text-base">Technical reasoning</span>
            <span className="text-xl font-bold text-brand tabular-nums sm:text-2xl sm:text-white">86</span>
          </div>
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-200 sm:mt-2 sm:bg-white/20">
            <span className="block h-full w-[86%] rounded-full bg-brand sm:bg-blue-200" />
          </span>
          <p className="mt-2 text-[0.8125rem] leading-snug tracking-[-0.01em] text-slate-600 sm:mt-3 sm:text-sm sm:tracking-normal sm:leading-relaxed sm:text-white/90 lg:text-base">Next time, say how long you keep the key and why.</p>
        </div>
      </div>
    </figure>
  );
}
