import crypto from "crypto";

// SHA-256 hex (64 chars) of the emailed token; this is what the DB stores.
export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
