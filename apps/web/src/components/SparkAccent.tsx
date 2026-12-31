import type { SVGProps } from "react";

export function SparkAccent({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 38 42" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="m24 4 1.5 10M6 12l10 8M4 31l12-3" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
