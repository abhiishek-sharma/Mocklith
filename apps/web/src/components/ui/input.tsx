import * as React from "react";
import { cn } from "@/lib/utils";

const controlClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-base text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-300 focus-visible:border-brand focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        controlClass, "h-11 min-w-0 sm:h-10",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      controlClass, "min-h-24 resize-y py-2",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      controlClass, "h-11 min-w-0 sm:h-10",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
