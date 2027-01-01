import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { auth } from "./auth.js";
import { env } from "./env.js";
import { HttpError } from "./errors.js";
import { addressOf, limitUse } from "./limits.js";

/** The public test account, made by `npm run seed`. */
export const TEST_LOGIN_EMAIL = "demo@studiospace.app";

/** True when the site may offer "Use the test account". */
export const testLogin = Boolean(env.TEST_LOGIN_PASSWORD);

/** Logs in to the test account, so its password never has to be in the site's code. */
export const logInToTestAccount: RequestHandler = async (req, res) => {
  if (!env.TEST_LOGIN_PASSWORD) throw new HttpError(404, "The test login is switched off.");
  await limitUse(`test-login:${addressOf(req)}`, 30, 60);

  const answer = await auth.api.signInEmail({
    body: { email: TEST_LOGIN_EMAIL, password: env.TEST_LOGIN_PASSWORD },
    headers: fromNodeHeaders(req.headers),
    asResponse: true,
  });
  if (!answer.ok) throw new HttpError(503, "The test account isn't set up yet.");
  for (const cookie of answer.headers.getSetCookie()) res.append("set-cookie", cookie);
  res.json({ ok: true });
};
