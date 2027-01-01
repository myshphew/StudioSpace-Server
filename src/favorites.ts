import { Router } from "express";
import { ObjectId } from "mongodb";
import { favorites, studios } from "./collections.js";
import { requireUser } from "./require-user.js";
import { cards, MISSING, visibleStudio } from "./studios.js";
import { toId } from "./validate.js";

/** Saved studios. Every route works only with the signed-in person's own list. */
export const favoritesRouter = Router();
favoritesRouter.use(requireUser);

favoritesRouter.get("/", async (req, res) => {
  const userId = req.user!.id;
  const saved = await favorites.find({ userId }).sort({ createdAt: -1, _id: -1 }).toArray();
  const found = await studios
    .find({
      _id: { $in: saved.map((favorite) => favorite.studioId) },
      // A studio its host has put away stays saved, and shows again when it returns.
      $or: [{ status: { $in: ["active", "paused"] } }, { ownerId: userId }],
    })
    .toArray();
  const byId = new Map(found.map((studio) => [String(studio._id), studio]));
  const inOrder = saved.flatMap((favorite) => byId.get(String(favorite.studioId)) ?? []);
  res.json({ studios: await cards(inOrder) });
});

// Saving twice, or removing something that isn't saved, changes nothing and is fine.
favoritesRouter.put("/:id", async (req, res) => {
  const { studio } = await visibleStudio(req);
  await favorites.updateOne(
    { userId: req.user!.id, studioId: studio._id },
    { $setOnInsert: { _id: new ObjectId(), createdAt: new Date() } },
    { upsert: true },
  );
  res.json({ ok: true });
});

favoritesRouter.delete("/:id", async (req, res) => {
  const studioId = toId(req.params.id, MISSING);
  await favorites.deleteOne({ userId: req.user!.id, studioId });
  res.json({ ok: true });
});
