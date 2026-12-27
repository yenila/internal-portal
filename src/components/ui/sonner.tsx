"use client";

import { Check } from "lucide-react";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      duration={3000}
      offset={24}
      mobileOffset={16}
      visibleToasts={1}
      icons={{ success: <Check size={16} aria-hidden /> }}
      toastOptions={{
        unstyled: true,
        className: "flex w-max max-w-full items-center gap-2 rounded-lg border bg-card px-4 py-3 font-sans text-sm font-medium text-foreground shadow-sm motion-safe:duration-200! focus-visible:outline-2! focus-visible:outline-ring!",
      }}
    />
  );
}
