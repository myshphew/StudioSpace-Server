import { toNodeHandler } from "better-auth/node";
import express from "express";
import helmet from "helmet";
import { auth } from "./auth.js";
import { db } from "./db.js";
import { handleError, notFound } from "./errors.js";
import { requireUser } from "./require-user.js";

export function createApp() {
  const app = express();
  app.use(helmet());

  // Better Auth reads the request itself, so it must come before express.json().
  app.all("/api/auth/*splat", toNodeHandler(auth));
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

  app.get("/api/me", requireUser, (req, res) => {
    res.json({ user: req.user });
  });

  // Studios and bookings go here.

  app.use(notFound);
  app.use(handleError);
  return app;
}
