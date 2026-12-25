"use client";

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
      <button onClick={logout} disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
      {failed && <p role="alert">Unable to sign out. Please try again.</p>}
    </>
  );
}
