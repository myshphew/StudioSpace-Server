import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { checkAccountRequest } from "./account-rules.js";
import { client, db } from "./db.js";
import { env } from "./env.js";
import { countUse, waitingTime } from "./limits.js";

/** True when both Google keys are set. The site turns its Google button on or off with this. */
export const googleLogin = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** Where app.ts puts the visitor's address. */
export const CLIENT_ADDRESS = "x-client-address";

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
  // Slows down guessing. Better Auth only does this on the live site.
  rateLimit: {
    storage: "database",
    customRules: { "/sign-up/email": { window: 10 * 60, max: 10 } },
  },
  advanced: { ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS] } },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // One account can't be guessed at from many addresses either. Without a
      // request it's the test account's own button, see test-login.ts.
      if (ctx.path === "/sign-in/email" && ctx.request) {
        const wait = await countUse(`login:${String(ctx.body?.email).toLowerCase()}`, 20, 15);
        if (wait > 0) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: `Too many tries. Please try again in ${waitingTime(wait)}.`,
          });
        }
      }

      const checked = checkAccountRequest(ctx.path, ctx.body);
      if (!checked) return;
      if (checked.problem) throw new APIError("BAD_REQUEST", { message: checked.problem });
      return { context: { body: checked.body } };
    }),
  },
});

export type SessionUser = typeof auth.$Infer.Session.user;
