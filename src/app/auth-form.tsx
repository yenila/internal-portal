"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState, type SubmitEvent } from "react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const registering = mode === "register";
  const [admin, setAdmin] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");

    try {
      if (registering) {
        const response = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        });
        if (response.ok) setRegistered(true);
        else setError((await response.json()).error);
        return;
      }

      const result = await signIn("credentials", {
        email: fields.email,
        password: fields.password,
        callbackUrl: "/announcements",
        redirect: false,
      });
      if (result?.error === "CredentialsSignin") {
        setError("Incorrect email or password.");
      } else if (result?.ok && !result.error && result.url &&
        new URL(result.url).pathname === "/announcements") {
        window.location.replace("/announcements");
      } else {
        setError("Unable to sign in. Please try again.");
      }
    } catch {
      setError("Could not complete the request. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (registered) {
    return (
      <>
        <h1 role="status">Account created</h1>
        <p><Link href="/login">Sign in to TeamBoard</Link></p>
      </>
    );
  }

  return (
    <>
      <h1>{registering ? "Create your account" : "Sign in"}</h1>
      <form method="post" onSubmit={submit} aria-busy={pending}>
        {registering && (
          <label>
            Full name
            <input name="name" autoComplete="name" maxLength={100} required />
          </label>
        )}
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 12 : 1}
            maxLength={128}
            aria-describedby={registering ? "password-help" : undefined}
            required
          />
        </label>
        {registering && (
          <>
            <small id="password-help">Use 12 to 128 characters.</small>
            <label>
              Confirm password
              <input name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} required />
            </label>
            <label>
              Account type
              <select name="role" onChange={(event) => setAdmin(event.target.value === "ADMIN")}>
                <option value="EMPLOYEE">Employee</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            {admin && (
              <label>
                Admin access code
                <input name="adminAccessCode" type="password" autoComplete="off" maxLength={256} required />
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={pending}>
          {registering
            ? pending ? "Creating account…" : "Create account"
            : pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="switch">
        {registering ? "Already have an account? " : "New to TeamBoard? "}
        <Link href={registering ? "/login" : "/register"}>
          {registering ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}
