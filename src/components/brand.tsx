import { cn } from "../lib/utils";

export function Brand({ className }: { className?: string }) {
  return <p className={cn("text-[1.375rem] font-semibold tracking-tight", className)}>Internal Portal</p>;
}
