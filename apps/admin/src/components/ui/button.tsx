import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";
import { BrandSpinner } from "@/components/brand/animations";

const buttonVariants = cva(
  "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-accent text-white shadow-sm hover:bg-accent-strong active:scale-[0.98]",
        outline: "border border-line bg-white text-foreground hover:bg-surface-secondary active:scale-[0.98]",
        ghost: "text-muted hover:bg-surface-secondary hover:text-foreground active:scale-[0.98]",
        destructive: "bg-[#FF3B30] text-white hover:bg-[#E0352B] active:scale-[0.98]",
      },
      size: {
        default: "px-4",
        sm: "min-h-9 rounded-lg px-3 text-xs",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /**
     * Shows the brand spinner and disables the button. When left out, a disabled button whose
     * label ends in "…" (the app's convention for work in progress, such as "Saving…") counts as
     * loading too.
     */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const busy =
    loading ?? (Boolean(disabled) && typeof children === "string" && children.endsWith("…"));
  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      className={cn(buttonVariants({ variant, size }), busy && "disabled:opacity-80", className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? (
        <BrandSpinner
          size={size === "sm" ? 16 : 18}
          color={variant === "default" || variant === "destructive" || !variant ? "#FFFFFF" : undefined}
        />
      ) : null}
      {children}
    </button>
  );
}
