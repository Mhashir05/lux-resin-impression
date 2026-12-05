import { NextRequest, NextResponse } from "next/server";
import { handlers } from "../../../../lib/auth";
import {
  clientIp,
  recordHit,
  resetRateLimit,
  retryAfterSeconds,
  type RateLimit,
} from "../../../../lib/rate-limit";

const LOGIN_LIMIT: RateLimit = { limit: 5, windowMs: 15 * 60 * 1000 };
const CREDENTIALS_CALLBACK = /\/api\/auth\/callback\/(credentials|customer)$/;

export const { GET } = handlers;

// Wraps the credentials callback rather than authorize() so a blocked attempt
// gets a real 429 and the providers stay untouched. Only failed attempts count.
export async function POST(request: NextRequest) {
  if (!CREDENTIALS_CALLBACK.test(request.nextUrl.pathname)) {
    return handlers.POST(request);
  }

  const form = await request.clone().formData().catch(() => null);
  const email = String(form?.get("email") ?? "").trim().toLowerCase();
  const key = `login:${clientIp(request)}:${email}`;

  const retryAfter = retryAfterSeconds(key, LOGIN_LIMIT);
  if (retryAfter > 0) {
    // next-auth/react's signIn() reads `url` and surfaces its error/code params.
    const url = new URL("/api/auth/error", request.nextUrl.origin);
    url.searchParams.set("error", "CredentialsSignin");
    url.searchParams.set("code", "rate_limited");
    return NextResponse.json(
      { url: url.toString(), error: "Too many attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const response = await handlers.POST(request);
  const loggedIn = response.headers
    .getSetCookie()
    .some((cookie) => /authjs\.session-token(\.\d+)?=[^;]/.test(cookie));

  if (loggedIn) resetRateLimit(key);
  else recordHit(key, LOGIN_LIMIT);
  return response;
}
