import type { NextAuthConfig } from "next-auth";

// Shared between proxy.ts (edge) and lib/auth.ts (Node, with providers) — keep
// this free of bcrypt/Prisma so it stays edge-compatible.
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;

export const authConfig: NextAuthConfig = {
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/admin/login",
  },
  callbacks: {
    authorized({ auth, request }) {
      const isAdmin = auth?.user?.role === "admin";
      const isOnAdmin = request.nextUrl.pathname.startsWith("/admin");
      const isOnLogin = request.nextUrl.pathname === "/admin/login";

      // A customer session is "logged in" too, so this checks role, not just
      // presence of a session — otherwise a customer could reach /admin/*.
      if (isOnAdmin && !isOnLogin && !isAdmin) {
        return false;
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        if (user.role === "admin") token.adminExpiresAt = Date.now() + ADMIN_SESSION_MS;
      }
      // Absolute cap, unlike maxAge which slides forward on every session read.
      if (token.role === "admin" && (typeof token.adminExpiresAt !== "number" || Date.now() > token.adminExpiresAt)) {
        return null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as "admin" | "customer";
        session.user.id = token.sub as string;
      }
      return session;
    },
  },
  providers: [],
};