"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import { useState } from "react";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function logout() {
    setPending(true);
    setFailed(false);
    try {
      const result = await signOut({ redirect: false, callbackUrl: "/login" });
      if (!result.url || new URL(result.url).pathname !== "/login") throw new Error();
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <>
      <button
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-white/10"
        onClick={logout}
        disabled={pending}
      >
        <LogOut aria-hidden size={17} />
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {failed && <p className="px-3 text-red-200" role="alert">Unable to sign out. Please try again.</p>}
    </>
  );
}
