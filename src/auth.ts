import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { client, db } from "./db.js";
import { env } from "./env.js";

/** Requests that set a password, and the field each one uses. */
const PASSWORD_FIELD: Record<string, string> = {
  "/sign-up/email": "password",
  "/change-password": "newPassword",
};

export const auth = betterAuth({
  // The site's address, not this server's: the client passes /api through to
  // here, so cookies belong to the site.
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.BETTER_AUTH_URL],
  secret: env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db, { client }),
  emailAndPassword: {
    enabled: true,
    // The brief sends new users to the Login page.
    autoSignIn: false,
    minPasswordLength: 6,
  },
  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},
  session: {
    // Adds the JWT the brief asks for, in its own HttpOnly cookie.
    cookieCache: { enabled: true, strategy: "jwt", maxAge: 5 * 60 },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const field = PASSWORD_FIELD[ctx.path];
      if (!field) return;
      const password = String(ctx.body?.[field] ?? "");
      if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
        throw new APIError("BAD_REQUEST", {
          message: "Use at least one uppercase and one lowercase letter.",
        });
      }
    }),
  },
});

export type SessionUser = typeof auth.$Infer.Session.user;
