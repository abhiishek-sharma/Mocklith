import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl text-center font-sans text-sm font-bold transition-[background-color,border-color,color,transform,box-shadow] motion-reduce:transition-none enabled:active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer sm:whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border border-brand-lip bg-brand text-white shadow-[0_4px_0_var(--color-brand-lip)] hover:bg-brand-hover active:translate-y-0.5 active:shadow-none",
        primary: "border border-brand-lip bg-brand text-white shadow-[0_4px_0_var(--color-brand-lip)] hover:bg-brand-hover active:translate-y-0.5 active:shadow-none",
        outline: "border border-brand/30 bg-white/70 text-brand hover:bg-sage",
        secondary: "border border-edge bg-white text-brand shadow-[0_4px_0_#d8d2c5] hover:bg-sage active:translate-y-0.5 active:shadow-none",
        ghost: "text-brand hover:bg-sage active:translate-y-0.5",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        default: "min-h-11 px-4 py-2 sm:min-h-10",
        sm: "min-h-10 px-3 text-sm sm:h-8 sm:min-h-0 sm:text-xs",
        lg: "min-h-12 px-5 text-sm",
        icon: "size-11 sm:size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const TactileButton = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
TactileButton.displayName = "TactileButton";

export const Button = TactileButton;
