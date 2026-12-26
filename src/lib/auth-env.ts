import "server-only";

const secret = process.env.AUTH_SECRET;
if (!secret || secret.trim().length < 32) {
  throw new Error("Configure AUTH_SECRET with at least 32 random characters.");
}

const site = URL.parse(process.env.NEXTAUTH_URL ?? "");
const localHttp = site?.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);

if (!site || (site.protocol !== "https:" && !localHttp) ||
    site.username || site.password || site.href !== site.origin + "/") {
  throw new Error("Set NEXTAUTH_URL to the HTTPS site origin or local development origin.");
}

export const authSecret = secret;
export const authOrigin = site.origin;

export function allowDemoAdminSignup() {
  return process.env.ALLOW_DEMO_ADMIN_SIGNUP === "true";
}
