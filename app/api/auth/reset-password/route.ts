import { prisma } from "@/lib/prisma";
import { hashPassword, MIN_PASSWORD_LENGTH, passwordTooShortError } from "@/lib/password";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { hashResetToken } from "@/lib/reset-token";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const limited = rateLimit(`reset:${clientIp(request)}`, { limit: 10, windowMs: 60 * 60 * 1000 });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 }
    );
  }

  const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const token = typeof fields.token === "string" ? fields.token : "";
  const password = typeof fields.password === "string" ? fields.password : "";

  if (!token || !password) {
    return NextResponse.json({ error: "Missing token or password" }, { status: 400 });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: passwordTooShortError() }, { status: 400 });
  }

  const customer = await prisma.customer.findFirst({
    where: { resetToken: hashResetToken(token) },
  });

  if (!customer || !customer.resetTokenExpiresAt || customer.resetTokenExpiresAt < new Date()) {
    return NextResponse.json(
      { error: "This reset link is invalid or has expired" },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(password);
  await prisma.customer.update({
    where: { id: customer.id },
    data: { passwordHash, resetToken: null, resetTokenExpiresAt: null },
  });

  return NextResponse.json({ success: true });
}
