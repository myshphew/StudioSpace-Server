import { toNodeHandler } from "better-auth/node";
import express from "express";
import helmet from "helmet";
import { auth, googleLogin } from "./auth.js";
import { bookingsRouter } from "./bookings.js";
import { db } from "./db.js";
import { handleError, notFound } from "./errors.js";
import { favoritesRouter } from "./favorites.js";
import { requireOwnSite, requireUser } from "./require-user.js";
import { studiosRouter } from "./studios.js";
import { logInToTestAccount, testLogin } from "./test-login.js";
import { photoUpload, uploadsRouter } from "./uploads.js";

export function createApp() {
  const app = express();
  app.use(helmet());

  // Better Auth reads the request itself, so it must come before express.json().
  app.all("/api/auth/*splat", toNodeHandler(auth));
  app.use(requireOwnSite);
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", async (_req, res) => {
    const connected = await db.command({ ping: 1 }).then(
      () => true,
      () => false,
    );
    res
      .status(connected ? 200 : 503)
      .json({ ok: connected, database: connected ? "connected" : "unavailable" });
  });

  // Tells the site which optional parts are switched on. Never include secrets here.
  app.get("/api/settings", (_req, res) => {
    res.json({ googleLogin, testLogin, photoUpload });
  });

  app.post("/api/test-login", logInToTestAccount);

  app.get("/api/me", requireUser, (req, res) => {
    res.json({ user: req.user });
  });

  app.use("/api/studios", studiosRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/favorites", favoritesRouter);
  app.use("/api/uploads", uploadsRouter);

  app.use(notFound);
  app.use(handleError);
  return app;
}
