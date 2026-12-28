"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState, type SubmitEvent } from "react";
import { Brand } from "../components/brand";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { NativeSelect } from "../components/ui/native-select";

const rateLimited = "Too many attempts. Please try again shortly.";
const requestFailed = "Could not complete the request. Please try again.";

// v4 parses JSON and a callback URL before returning the status. A firewall
// response can fail either step. Use only a fresh, same-origin status when
// the browser exposes it, otherwise keep the generic failure message.
function loginWasLimited(started: number) {
  const callback = new URL("/api/auth/callback/credentials", window.location.origin);
  return performance.getEntriesByName?.(callback.href, "resource").some(entry =>
    entry.startTime >= started && "responseStatus" in entry && entry.responseStatus === 429,
  );
}

async function registrationFailure(response: Response) {
  if (response.status === 429) return rateLimited;
  if (response.status === 409) return "Unable to register this email. Try signing in.";
  if (response.status === 403) return "Registration is not allowed for this request.";
  if (response.status === 400) {
    const { error } = await response.json();
    if (error === "Passwords do not match." || error === "Use 8 to 128 characters for your password.") {
      return error;
    }
    return "Check your name, email address and account details.";
  }
  return "Registration is temporarily unavailable.";
}

function PasswordField({ registering, confirm = false }: { registering: boolean; confirm?: boolean }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? "confirmPassword" : "password";
  const help = registering && !confirm;

  return (
    <div className="space-y-1">
      <label htmlFor={name}>{confirm ? "Confirm password" : "Password"}</label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          data-custom-reveal=""
          className="pr-12"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={8}
          maxLength={128}
          aria-describedby={help ? "password-help" : undefined}
          required
        />
        <Button
          variant="ghost"
          className="absolute top-1/2 right-1 size-8 min-h-8 -translate-y-1/2 rounded-md p-0 focus-visible:outline-offset-0"
          aria-label={`${visible ? "Hide" : "Show"} ${confirm ? "password confirmation" : "password"}`}
          aria-controls={name}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </Button>
      </div>
      {help && <p id="password-help" className="text-xs text-muted-foreground">At least 8 characters.</p>}
    </div>
  );
}

type AuthFormProps = {
  mode: "login" | "register";
  allowAdmin?: boolean;
};

export function AuthForm({ mode, allowAdmin = false }: AuthFormProps) {
  const registering = mode === "register";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (registering && fields.password !== fields.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    setError("");

    const started = performance.now();
    try {
      if (registering) {
        const response = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        });
        if (response.status === 201 && (await response.json()).registered === true) {
          setRegistered(true);
        } else {
          setError(await registrationFailure(response));
        }
        return;
      }

      const result = await signIn("credentials", {
        email: fields.email,
        password: fields.password,
        callbackUrl: "/announcements",
        redirect: false,
      });
      if (result?.status === 429) {
        setError(rateLimited);
      } else if (result?.error === "CredentialsSignin") {
        setError("Incorrect email or password.");
      } else if (result?.ok && !result.error && result.url &&
        new URL(result.url).pathname === "/announcements") {
        window.location.replace("/announcements");
      } else {
        setError("Unable to sign in. Please try again.");
      }
    } catch {
      setError(!registering && loginWasLimited(started) ? rateLimited : requestFailed);
    } finally {
      setPending(false);
    }
  }

  const action = registering ? "Create account" : "Sign in";
  const busy = registering ? "Creating account…" : "Signing in…";
  const link = "inline-block font-semibold text-accent underline-offset-4 hover:underline focus-visible:underline";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[29rem] flex-col justify-center gap-4 p-4">
      <Brand className="text-center text-2xl leading-tight sm:text-[1.75rem]" />
      <Card className="px-5 py-6 shadow-xs sm:p-8">
        {registered ? (
          <div role="status" className="space-y-4 text-center">
            <h1>Account created</h1>
            <Link href="/login" className={link}>Sign in to Internal Portal</Link>
          </div>
        ) : (
          <>
            <header className="text-center">
              <h1>{registering ? "Create your account" : "Welcome back"}</h1>
              <p className="mt-1 text-[15px] text-muted-foreground">
                {registering ? "Join your team's workspace." : "Sign in to your workspace."}
              </p>
            </header>
            <form method="post" className="mt-5 grid gap-3 [&_input]:h-10.5 [&_select]:h-10.5" onSubmit={submit} aria-busy={pending}>
              {registering && (
                <div className="space-y-1">
                  <label htmlFor="name">Full name</label>
                  <Input id="name" name="name" autoComplete="name" maxLength={100} required />
                </div>
              )}
              <div className="space-y-1">
                <label htmlFor="email">Email</label>
                <Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
              </div>
              {registering && (
                allowAdmin ? (
                  <div className="space-y-1">
                    <label htmlFor="role">Role</label>
                    <NativeSelect id="role" name="role">
                      <option value="EMPLOYEE">Employee</option>
                      <option value="ADMIN">Admin</option>
                    </NativeSelect>
                  </div>
                ) : (
                  <input type="hidden" name="role" value="EMPLOYEE" />
                )
              )}
              <PasswordField registering={registering} />
              {registering && <PasswordField registering confirm />}
              {error && <p role="alert">{error}</p>}
              <Button type="submit" className="mt-1 min-h-10.5 w-full" disabled={pending} aria-live="polite">
                {pending && <LoaderCircle className="animate-spin" size={16} aria-hidden />}
                {pending ? busy : action}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {registering ? "Already have an account? " : "New to Internal Portal? "}
              <Link href={registering ? "/login" : "/register"} className={link}>
                {registering ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </>
        )}
      </Card>
    </main>
  );
}
