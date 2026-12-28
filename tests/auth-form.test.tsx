// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { signIn, signOut } from "next-auth/react";
import { AuthForm } from "../src/app/auth-form";
import { LogoutButton } from "../src/app/logout-button";

vi.mock("next-auth/react", () => ({ signIn: vi.fn(), signOut: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function submitAuthForm(mode: "login" | "register") {
  render(<AuthForm mode={mode} allowAdmin />);
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Email", "fixture@example.test");
  fill("Password", "test-only");
  if (mode === "register") {
    fill("Full name", "Fixture");
    fill("Confirm password", "test-only");
    fill("Role", "ADMIN");
  }
  const button = screen.getByRole("button", { name: mode === "login" ? "Sign in" : "Create account" });
  fireEvent.click(button);
  return button;
}

const limited = "Too many attempts. Please try again shortly.";

it.each(["application/json", "text/html"])("recovers from a %s registration 429 without showing its body", async (type) => {
  const request = vi.fn().mockResolvedValue(new Response(type === "text/html" ? "private" : '{"error":"private"}', {
    status: 429, headers: { "Content-Type": type },
  }));
  vi.stubGlobal("fetch", request);
  const button = submitAuthForm("register");
  expect((await screen.findByRole("alert")).textContent).toBe(limited);
  expect(button).toHaveProperty("disabled", false);
  expect(screen.getByLabelText("Role")).toHaveProperty("value", "ADMIN");
  expect(screen.getByLabelText("Email")).toHaveProperty("value", "fixture@example.test");
  expect(request).toHaveBeenCalledOnce();
});

it("prioritizes an explicit login 429 over credential errors", async () => {
  vi.mocked(signIn).mockResolvedValueOnce({ error: "CredentialsSignin", url: null, status: 429, ok: false });
  const button = submitAuthForm("login");
  expect((await screen.findByRole("alert")).textContent).toBe(limited);
  expect(button).toHaveProperty("disabled", false);
  expect(signIn).toHaveBeenCalledOnce();
});

it.each([
  ["<html>private</html>", true],
  ['{"error":"private"}', true],
  ["<html>private</html>", false],
] as const)("handles v4 callback parsing failures without retrying (%#)", async (body, fresh) => {
  const actual = await vi.importActual<typeof import("next-auth/react")>("next-auth/react");
  vi.mocked(signIn).mockImplementationOnce(actual.signIn);
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ credentials: { type: "credentials" } }))
    .mockResolvedValueOnce(Response.json({ csrfToken: "fixture" }))
    .mockResolvedValueOnce(new Response(body, { status: 429 }));
  vi.stubGlobal("fetch", request);
  const timing = vi.fn(() => [{ startTime: fresh ? 20 : 5, responseStatus: 429 }]);
  vi.stubGlobal("performance", { now: () => 10, getEntriesByName: timing });
  const button = submitAuthForm("login");
  expect((await screen.findByRole("alert")).textContent).toBe(
    fresh ? limited : "Could not complete the request. Please try again.",
  );
  expect(timing).toHaveBeenCalledWith(window.location.origin + "/api/auth/callback/credentials", "resource");
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls[2][1].body.get("csrfToken")).toBe("fixture");
  expect(button).toHaveProperty("disabled", false);
  expect(screen.getByLabelText("Email")).toHaveProperty("value", "fixture@example.test");
});

it("restores the logout button after failure and navigates only after confirmed logout", async () => {
  const replace = vi.fn();
  vi.stubGlobal("window", Object.create(window, { location: { value: { replace } } }));
  vi.mocked(signOut).mockRejectedValueOnce(new Error("private"))
    .mockResolvedValueOnce({ url: "https://example.test/login" });
  render(<LogoutButton />);
  const button = screen.getByRole("button", { name: "Sign out" });
  fireEvent.click(button);
  expect((await screen.findByRole("alert")).textContent).toBe("Unable to sign out. Please try again.");
  expect(button).toHaveProperty("disabled", false);
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(button);
  await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/login"));
  expect(signOut).toHaveBeenCalledWith({ redirect: false, callbackUrl: "/login" });
});

it("toggles password visibility and reports rejected credentials generically", async () => {
  const user = userEvent.setup();
  vi.mocked(signIn).mockResolvedValueOnce({ error: "CredentialsSignin", url: null, status: 401, ok: false });
  render(<AuthForm mode="login" />);
  const password = screen.getByLabelText("Password");
  expect(password).toHaveProperty("type", "password");
  await user.click(screen.getByRole("button", { name: "Show password" }));
  expect(password).toHaveProperty("type", "text");
  await user.click(screen.getByRole("button", { name: "Hide password" }));
  expect(password).toHaveProperty("type", "password");
  await user.type(screen.getByLabelText("Email"), "alex@example.com");
  await user.type(password, "incorrect");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Incorrect email or password.");
});

it.each([
  { mode: "login", label: "Password", control: "password" },
  { mode: "register", label: "Password", control: "password" },
  { mode: "register", label: "Confirm password", control: "password confirmation" },
] as const)("keeps the $mode $label intact through keyboard reveal and hide", async ({ mode, label, control }) => {
  const user = userEvent.setup();
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<AuthForm mode={mode} />);
  const field = screen.getByLabelText(label);
  const toggle = screen.getByRole("button", { name: `Show ${control}` });
  expect(toggle.getAttribute("aria-controls")).toBe(field.id);
  expect(toggle).toHaveProperty("type", "button");
  expect(field).toHaveProperty("type", "password");
  expect(field).toHaveProperty("autocomplete", mode === "login" ? "current-password" : "new-password");
  await user.type(field, "sample value ");
  await user.tab();
  expect(document.activeElement).toBe(toggle);
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: `Hide ${control}` })).toBe(toggle);
  expect(field).toHaveProperty("type", "text");
  expect(field).toHaveProperty("value", "sample value ");
  if (mode === "register") {
    const other = screen.getByLabelText(label === "Password" ? "Confirm password" : "Password");
    expect(other).toHaveProperty("type", "password");
  }
  await user.keyboard(" ");
  expect(screen.getByRole("button", { name: `Show ${control}` })).toBe(toggle);
  expect(field).toHaveProperty("type", "password");
  expect(field).toHaveProperty("value", "sample value ");
  expect(signIn).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it.each([
  { allowAdmin: false, role: "EMPLOYEE" },
  { allowAdmin: true, role: "ADMIN" },
])("offers the allowed roles and prevents mismatches and repeated signup for $role", async ({ allowAdmin, role }) => {
  const user = userEvent.setup();
  const pending = Promise.withResolvers<Response>();
  const request = vi.fn().mockReturnValue(pending.promise);
  vi.stubGlobal("fetch", request);
  render(<AuthForm mode="register" allowAdmin={allowAdmin} />);
  if (allowAdmin) {
    const select = screen.getByRole("combobox", { name: "Role" });
    expect(select).toHaveProperty("value", "EMPLOYEE");
    await user.selectOptions(select, "Admin");
  } else {
    expect(screen.queryByRole("option", { name: "Admin" })).toBeNull();
  }
  await user.type(screen.getByLabelText("Full name"), "Alex West");
  await user.type(screen.getByLabelText("Email"), "alex@example.com");
  await user.type(screen.getByLabelText("Password"), "fictional-example");
  const confirm = screen.getByLabelText("Confirm password");
  await user.type(confirm, "fictional-exampl");
  const submit = screen.getByRole("button", { name: "Create account" });
  await user.click(submit);
  expect(screen.getByRole("alert").textContent).toBe("Passwords do not match.");
  expect(request).not.toHaveBeenCalled();
  await user.type(confirm, "e");
  await user.dblClick(submit);
  expect(submit).toHaveProperty("disabled", true);
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.parse(request.mock.calls[0][1].body)).toHaveProperty("role", role);
  pending.resolve(Response.json({ registered: true }, { status: 201 }));
  expect(await screen.findByText("Account created")).toBeTruthy();
});
