"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Brand } from "../components/brand";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "../components/ui/sheet";
import { LogoutButton } from "./logout-button";

type Props = {
  name: string;
  role: "ADMIN" | "EMPLOYEE";
  active: "/announcements" | "/team";
  children: ReactNode;
};

export function AppShell({ name, role, active, children }: Props) {
  const [open, setOpen] = useState(false);
  const roleLabel = role === "ADMIN" ? "Admin" : "Employee";

  const content = (
    <>
      <div className="mb-4 border-b border-white/15 px-3 py-5 text-white"><Brand /></div>
      <nav aria-label="Workspace" className="space-y-1">
        {[
          { href: "/announcements", label: "Announcements" },
          { href: "/team", label: "Team" },
        ].map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={href === active ? "page" : undefined}
            className="block rounded-md px-3 py-2.5 text-[15px] font-medium hover:bg-white/10 aria-[current=page]:bg-white/12 aria-[current=page]:text-white aria-[current=page]:inset-shadow-[3px_0_0] aria-[current=page]:inset-shadow-sidebar-accent"
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto pt-8 pb-4">
        <div className="mb-2 border-t border-white/15 px-3 pt-5 pb-1 text-sm wrap-anywhere" role="group" aria-label={`${name} (${roleLabel})`}>
          <p className="font-medium text-white">{name}</p>
          <p className="mt-0.5 text-slate-400">{roleLabel}</p>
        </div>
        <LogoutButton />
      </div>
    </>
  );

  return (
    <div className="lg:pl-60">
      <a className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:bg-card focus:p-2" href="#content">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col overflow-y-auto bg-sidebar px-4 text-sidebar-foreground lg:flex">
        {content}
      </aside>
      <header className="flex h-16 items-center justify-between bg-sidebar px-4 text-white lg:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger aria-label="Open navigation" className="rounded-lg p-2 hover:bg-white/10">
            <Menu size={22} />
          </SheetTrigger>
          <SheetContent side="left" className="bg-sidebar px-4 text-sidebar-foreground" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            {content}
          </SheetContent>
        </Sheet>
      </header>
      <main id="content" className="@container mx-auto max-w-[1216px] px-4 py-6 sm:px-8 sm:py-10 xl:px-12">
        {children}
      </main>
    </div>
  );
}
