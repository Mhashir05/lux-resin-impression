import { NextResponse } from "next/server";

// shortcut: in-memory sliding window, so limits are per server instance and
// reset on restart. Fine for a single server; move to a shared store (e.g.
// Redis) if this ever runs on multiple instances.

export type RateLimit = { limit: number; windowMs: number };

const MAX_KEYS = 10_000;

// On globalThis so every route bundle in the process shares one store.
const globalForRateLimit = globalThis as unknown as {
  rateLimitHits: Map<string, number[]> | undefined;
};
const hits = (globalForRateLimit.rateLimitHits ??= new Map<string, number[]>());

function recent(key: string, windowMs: number, now: number): number[] {
  const kept = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (kept.length > 0) hits.set(key, kept);
  else hits.delete(key);
  return kept;
}

function sweep(now: number) {
  if (hits.size < MAX_KEYS) return;
  // Windows here are at most 1 hour; anything older is dead.
  for (const [key, times] of hits) {
    if (now - times[times.length - 1] >= 60 * 60 * 1000) hits.delete(key);
  }
}

// Seconds until the next hit is allowed, or 0 if under the limit. Does not record.
export function retryAfterSeconds(key: string, { limit, windowMs }: RateLimit): number {
  const now = Date.now();
  const times = recent(key, windowMs, now);
  if (times.length < limit) return 0;
  return Math.max(1, Math.ceil((times[times.length - limit] + windowMs - now) / 1000));
}

export function recordHit(key: string, { windowMs }: RateLimit) {
  const now = Date.now();
  sweep(now);
  hits.set(key, [...recent(key, windowMs, now), now]);
}

export function resetRateLimit(key: string) {
  hits.delete(key);
}

export function tooManyRequests(retryAfter: number) {
  return NextResponse.json(
    { error: "Too many attempts. Please try again later." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

// Checks and records one hit; returns a 429 response when over the limit.
export function rateLimit(key: string, limit: RateLimit): NextResponse | null {
  const retryAfter = retryAfterSeconds(key, limit);
  if (retryAfter > 0) return tooManyRequests(retryAfter);
  recordHit(key, limit);
  return null;
}

// x-forwarded-for is client-controlled unless a proxy in front overwrites it,
// so only trust it when deployed behind one. Junk values fall back to a single
// shared bucket rather than letting arbitrary strings become keys.
export function clientIp(request: Request): string {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = first || request.headers.get("x-real-ip")?.trim() || "";
  return /^[0-9a-fA-F:.]{2,45}$/.test(candidate) ? candidate : "unknown";
}
