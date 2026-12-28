import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authOptions } from "../../../../lib/auth";

const handler = NextAuth(authOptions);

export { handler as GET };

export async function POST(request: NextRequest, context: RouteContext<"/api/auth/[...nextauth]">) {
  // v4 forwards browser diagnostics to the server logger with a client-selected
  // level and code. Acknowledge the beacon without reading or logging its body.
  const { nextauth } = await context.params;
  if (nextauth[0] === "_log") return new Response(null, { status: 204 });
  return handler(request, context);
}
