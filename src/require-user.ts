import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { auth, type SessionUser } from "./auth.js";
import { env } from "./env.js";
import { HttpError } from "./errors.js";

declare global {
  namespace Express {
    interface Request {
      /** The signed-in user. Set by `requireUser`. */
      user?: SessionUser;
    }
  }
}

/** Put this before every private route. Answers 401 when nobody is signed in. */
export const requireUser: RequestHandler = async (req, _res, next) => {
  const isChange = !["GET", "HEAD"].includes(req.method);

  // Stops other websites from making changes with someone's login.
  if (isChange && req.headers.origin !== env.BETTER_AUTH_URL) {
    throw new HttpError(403, "This request isn't allowed.");
  }

  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    // For changes, ask the database, so a cancelled login stops working at once.
    query: { disableCookieCache: isChange },
  });
  if (!session) throw new HttpError(401, "Please log in first.");

  req.user = session.user;
  next();
};
