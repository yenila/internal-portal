import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary",
        outline: "border border-input bg-card enabled:hover:bg-muted enabled:active:bg-border",
        ghost: "text-secondary-foreground enabled:hover:bg-muted enabled:hover:text-foreground enabled:active:bg-border",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Button({
  className, variant, type = "button", ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button type={type} data-slot="button"
      className={cn(buttonVariants({ variant }), className)} {...props} />
  );
}
