import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn("h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base shadow-xs placeholder:text-muted-foreground aria-invalid:border-destructive md:text-sm", className)}
      {...props}
    />
  );
}
