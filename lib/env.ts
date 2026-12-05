const DEV_BASE_URL = "http://localhost:3000";

// Links in emails are built from this, never from request headers, so a forged
// Host header can't redirect a reset link to another domain.
export function getAppBaseUrl(): string {
  const value = process.env.APP_BASE_URL?.trim().replace(/\/+$/, "");
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_BASE_URL must be set in production (e.g. https://www.example.com)");
  }
  return DEV_BASE_URL;
}

export function assertProductionEnv() {
  const problems: string[] = [];
  if ((process.env.AUTH_SECRET ?? "").length < 32) {
    problems.push("AUTH_SECRET must be at least 32 characters");
  }
  if (!process.env.DATABASE_URL) problems.push("DATABASE_URL is required");
  if (!process.env.APP_BASE_URL?.trim()) problems.push("APP_BASE_URL is required");
  if (problems.length > 0) {
    throw new Error(`Invalid production environment:\n- ${problems.join("\n- ")}`);
  }
}
