import { forwardRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[3px] font-extrabold uppercase tracking-[0.06em] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(.23,1,.32,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acid disabled:opacity-45 active:translate-y-px",
  {
    variants: {
      variant: {
        primary: "bg-acid text-black hover:bg-acid-2 hover:shadow-[0_0_28px_rgb(0_255_0/0.35)]",
        secondary: "border border-line-2 bg-surface-2 text-ink hover:border-line-3 hover:bg-surface-3",
        ghost: "text-ink-2 hover:bg-white/[0.06] hover:text-ink",
        danger: "border border-red/50 text-red hover:bg-red/10",
        outlineAcid: "border border-acid/60 text-acid hover:bg-acid/10",
      },
      size: {
        xs: "h-7 px-2.5 text-[10.5px]",
        sm: "h-8 px-3 text-[11px]",
        md: "h-10 px-4 text-[12px]",
        lg: "h-12 px-6 text-[13px]",
        xl: "h-16 px-8 text-[15px] tracking-[0.08em]",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(buttonVariants({ variant, size }), className)}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    {...props}
  >
    {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
    {children}
  </button>
));
Button.displayName = "Button";
