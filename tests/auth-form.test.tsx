// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { signIn } from "next-auth/react";
import { AuthForm } from "../src/app/auth-form";

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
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
