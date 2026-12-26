"use client";

import type { ComponentProps } from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

export function SheetContent({
  className, children, side = "right", closeDisabled, ...props
}: ComponentProps<typeof SheetPrimitive.Content> & { side?: "left" | "right"; closeDisabled?: boolean }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-40 bg-slate-950/45" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed inset-y-0 z-50 flex w-full flex-col overflow-y-auto bg-card shadow-xl",
          side === "left" ? "left-0 max-w-72" : "right-0 max-w-lg",
          className,
        )}
        {...props}
      >
        {children}
        <SheetClose disabled={closeDisabled} className="absolute top-3 right-3 rounded-lg p-2.5 hover:bg-current/10" aria-label="Close">
          <X aria-hidden size={19} />
        </SheetClose>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
