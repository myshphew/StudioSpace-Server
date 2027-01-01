import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";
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

/** The signed-in person, or undefined. Only for showing things, never before a change. */
export async function findUser(req: Request): Promise<SessionUser | undefined> {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  return session?.user;
}

/** Stops other websites from making changes with someone's login. */
export const requireOwnSite: RequestHandler = (req, _res, next) => {
  const isChange = !["GET", "HEAD"].includes(req.method);
  if (isChange && req.headers.origin !== env.BETTER_AUTH_URL) {
    throw new HttpError(403, "This request isn't allowed.");
  }
  next();
};

/** Put this before every private route. Answers 401 when nobody is signed in. */
export const requireUser: RequestHandler = async (req, _res, next) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    // For changes, ask the database, so a cancelled login stops working at once.
    query: { disableCookieCache: !["GET", "HEAD"].includes(req.method) },
  });
  if (!session) throw new HttpError(401, "Please log in first.");

  req.user = session.user;
  next();
};
