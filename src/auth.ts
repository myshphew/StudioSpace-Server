import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { checkAccountRequest } from "./account-rules.js";
import { client, db } from "./db.js";
import { env } from "./env.js";

/** True when both Google keys are set. The site turns its Google button on or off with this. */
export const googleLogin = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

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
  user: {
    additionalFields: {
      location: { type: "string", required: false },
      bio: { type: "string", required: false },
    },
  },
  session: {
    // Adds the JWT the brief asks for, in its own HttpOnly cookie.
    cookieCache: { enabled: true, strategy: "jwt", maxAge: 5 * 60 },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const checked = checkAccountRequest(ctx.path, ctx.body);
      if (!checked) return;
      if (checked.problem) throw new APIError("BAD_REQUEST", { message: checked.problem });
      return { context: { body: checked.body } };
    }),
  },
});

export type SessionUser = typeof auth.$Infer.Session.user;
