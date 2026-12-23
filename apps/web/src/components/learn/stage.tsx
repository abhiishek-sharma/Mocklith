"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import figurine from "@/assets/interviewer-figurine.webp";
import { levelNames, LEVELS } from "@/lib/learn";
import { cn } from "@/lib/utils";
import type { StageProps } from "./stage-canvas";

const StageCanvas = dynamic(() => import("./stage-canvas"), { ssr: false });

export interface LevelCount { done: number; total: number }

/** Quill on the stairs, with the same three levels as buttons underneath. */
export function Stage({ levels, standing, onPick, pickLabel }: {
  levels: LevelCount[];
  standing: number;
  onPick?: (level: number) => void;
  pickLabel?: string;
}) {
  const filled = levels.map(({ done, total }) => total ? done / total : 0) as StageProps["filled"];
  return (
    <div className="min-w-0">
      <div className="relative h-56 sm:h-64 lg:h-72">
        <StageCanvas filled={filled} standing={standing} onPick={onPick} />
        <Image src={figurine} alt="" width={224} height={224} unoptimized
          className="pointer-events-none relative mx-auto h-full w-auto object-contain peer-data-[stage-renderer=webgl]:invisible" />
      </div>
      <ul className="mx-auto grid max-w-lg grid-cols-3 gap-2" aria-label="Levels">
        {LEVELS.map((level, index) => {
          const content = (
            <>
              <span className="block text-xs font-semibold sm:text-sm">{levelNames[level]}</span>
              {levels[index].total > 0 && <span className="block text-xs text-white/85 tabular-nums">{levels[index].done} of {levels[index].total}</span>}
            </>
          );
          const style = cn("block w-full rounded-lg px-1 py-2 text-center", index === standing ? "bg-white/18" : "bg-white/8");
          return (
            <li key={level}>
              {onPick ? (
                <button type="button" aria-label={`${levelNames[level]} ${levels[index].done} of ${levels[index].total} done, ${pickLabel ?? "show"}`}
                  onClick={() => onPick(index)}
                  className={cn(style, "cursor-pointer hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white")}>
                  {content}
                </button>
              ) : <div className={style}>{content}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The stairs again, small enough for a list. */
export function Stairs({ levels, className }: { levels: LevelCount[]; className?: string }) {
  return (
    <svg viewBox="0 0 33 24" aria-hidden="true" className={cn("h-6 w-8 shrink-0", className)}>
      {levels.map(({ done, total }, index) => {
        const height = 8 + index * 8;
        const filled = total ? height * done / total : 0;
        return (
          <g key={index}>
            <rect x={index * 11} y={24 - height} width={10} height={height} rx={1.5} className="fill-slate-200" />
            {filled > 0 && <rect x={index * 11} y={24 - filled} width={10} height={filled} rx={1.5} className="fill-brand" />}
          </g>
        );
      })}
    </svg>
  );
}
