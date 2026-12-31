import { Check, Flag, Footprints, LockOpen } from "lucide-react";
import { QuillMascot } from "@/components/QuillMascot";
import { levelNames, LEVELS } from "@/lib/learn";
import { cn } from "@/lib/utils";

export interface LevelCount { done: number; total: number }

export function Stage({ levels, standing, onPick, pickLabel }: {
  levels: LevelCount[];
  standing: number;
  onPick?: (level: number) => void;
  pickLabel?: string;
}) {
  const finished = levels.some(({ done, total }) => total > 0 && done === total);
  const hasPath = levels.some(({ total }) => total > 0);

  return (
    <div className="min-w-0">
      <ol aria-label="Learning milestones" className="relative mx-auto grid max-w-xs gap-3 before:absolute before:top-6 before:bottom-6 before:left-7 before:border-l-2 before:border-dashed before:border-brand/30">
        {LEVELS.map((level, index) => {
          const { done, total } = levels[index];
          const complete = total > 0 && done === total;
          const current = hasPath && index === standing && !complete;
          const Icon = complete ? Check : current ? Footprints : index === 2 ? Flag : LockOpen;
          const label = (
            <>
              <span className={cn("relative grid size-14 shrink-0 place-items-center rounded-full border-2 shadow-[0_3px_0_var(--color-edge)]",
                complete ? "border-brand bg-brand text-white" : current ? "border-brand bg-pill text-brand" : "border-edge bg-surface text-brand")}>
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{levelNames[level]}</span>
                <span className="block text-xs text-body">{total ? `${done} of ${total} lessons` : "Path milestone"}</span>
              </span>
            </>
          );
          return (
            <li key={level} aria-current={current ? "step" : undefined}>
              {onPick ? (
                <button type="button" onClick={() => onPick(index)}
                  aria-label={`${levelNames[level]} ${total ? `${done} of ${total} lessons` : "Path milestone"}, ${pickLabel ?? "show"} ${levelNames[level]}`}
                  className="relative flex w-full cursor-pointer items-center gap-3 rounded-full text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand hover:bg-white/60">
                  {label}
                </button>
              ) : <div className="flex items-center gap-3">{label}</div>}
            </li>
          );
        })}
      </ol>
      <QuillMascot scene={hasPath ? "learning" : undefined} mood={finished ? "celebrating" : hasPath ? "encouraging" : "greeting"}
        message={finished ? "Milestone reached. Take a moment to notice what you can do now." : hasPath ? "One lesson at a time. I’ll be here at the next checkpoint." : "Pick a role to build your learning path."}
        className="mx-auto mt-5 max-w-xs [--quill-width:3.75rem]" />
    </div>
  );
}

export function Stairs({ levels, className }: { levels: LevelCount[]; className?: string }) {
  return (
    <svg viewBox="0 0 33 24" aria-hidden="true" className={cn("h-6 w-8 shrink-0", className)}>
      {levels.map(({ done, total }, index) => {
        const height = 8 + index * 8;
        const filled = total ? height * done / total : 0;
        return (
          <g key={index}>
            <rect x={index * 11} y={24 - height} width={10} height={height} rx={1.5} className="fill-sage" />
            {filled > 0 && <rect x={index * 11} y={24 - filled} width={10} height={filled} rx={1.5} className="fill-brand" />}
          </g>
        );
      })}
    </svg>
  );
}
