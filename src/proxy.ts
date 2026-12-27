import { decode, getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { authOrigin, authSecret } from "./lib/auth-env";
import { isInvalidSession, sessionUser } from "./lib/session";

const secure = authOrigin.startsWith("https:");
const cookieName = secure ? "__Secure-next-auth.session-token" : "next-auth.session-token";

// getServerSession cannot send cookie deletions from a Server Component.
// Only clean up rejected cookies here. Authorization still runs in the app.
export async function proxy(request: NextRequest) {
  const parts = request.cookies.getAll().filter(({ name }) =>
    name.startsWith(cookieName) && /^(\.\d+)?$/.test(name.slice(cookieName.length)),
  );
  if (!parts.length) return NextResponse.next();

  // Let v4 assemble chunks. Decode separately because getToken otherwise
  // converts even unexpected failures to null. Never fall back to a bearer token.
  const token = parts.some(part => part.value)
    ? await getToken({ req: request, cookieName, raw: true })
    : undefined;
  try {
    const payload = await decode({ token, secret: authSecret });
    if (payload) {
      sessionUser(payload);
      return NextResponse.next();
    }
  } catch (error) {
    // Leave unexpected failures to getServerSession and the app's error logger.
    if (!isInvalidSession(error)) return NextResponse.next();
  }

  request.cookies.delete(parts.map(({ name }) => name));
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const { name } of parts) {
    response.cookies.set(name, "", { maxAge: 0, path: "/", httpOnly: true, sameSite: "lax", secure });
  }
  return response;
}

export const config = {
  matcher: ["/", "/login", "/register", "/announcements", "/team", "/api/announcements", "/api/team"],
};
