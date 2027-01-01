import { Router, type Request } from "express";
import { ObjectId, type Filter, type Sort as MongoSort } from "mongodb";
import { accounts, bookings, favorites, reviews, studios, type Studio } from "./collections.js";
import { busyFrom } from "./bookings.js";
import { client } from "./db.js";
import { HttpError } from "./errors.js";
import { limitUse } from "./limits.js";
import { checkCategory } from "./lists.js";
import type { Sort } from "./options.js";
import { findUser, requireUser } from "./require-user.js";
import { addDays, freeStarts, nowInDhaka, weekdayOf, type Moment, type TimeRange } from "./schedule.js";
import {
  STUDIO_FIELDS,
  studioDetails,
  studioSearch,
  type StudioSearch,
} from "./studio-rules.js";
import { check, toId } from "./validate.js";

export const MISSING = "This studio doesn't exist.";

/** The last part keeps the order steady when studios are equal. */
const ORDER: Record<Sort, MongoSort> = {
  recommended: { reviewCount: -1, rating: -1, _id: 1 },
  rating: { rating: -1, reviewCount: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
  "price-asc": { hourlyRate: 1, _id: 1 },
  "price-desc": { hourlyRate: -1, _id: 1 },
};

/** Typed text is matched as plain text, never as a pattern. */
const contains = (value: string) => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const equals = (value: string) => new RegExp(`^${contains(value).source}$`, "i");

function searchFilter(query: StudioSearch): Filter<Studio> {
  const every: Filter<Studio>[] = [{ status: "active" }];
  // Every word has to appear somewhere, in any order.
  for (const word of query.search?.split(/\s+/).filter(Boolean).slice(0, 8) ?? []) {
    const fields = ["name", "tagline", "description", "category", "area", "city", "equipment", "amenities"];
    every.push({ $or: fields.map((field) => ({ [field]: contains(word) })) });
  }
  for (const word of query.location?.split(/[\s,]+/).filter(Boolean).slice(0, 8) ?? []) {
    every.push({ $or: [{ area: contains(word) }, { city: contains(word) }] });
  }
  for (const item of query.amenities ?? []) {
    every.push({ $or: [{ amenities: equals(item) }, { equipment: equals(item) }] });
  }
  if (query.category) every.push({ category: query.category });
  if (query.maxPrice !== undefined) every.push({ hourlyRate: { $lte: query.maxPrice } });
  if (query.minCapacity) every.push({ capacity: { $gte: query.minCapacity } });
  if (query.minRating) every.push({ rating: { $gte: query.minRating } });
  return { $and: every };
}

/** Confirmed bookings of these studios between two dates, by studio and then date. */
async function busyTimes(studioIds: ObjectId[], from: string, to: string) {
  const found = await bookings
    .find(
      { studioId: { $in: studioIds }, status: "confirmed", date: { $gte: from, $lte: to } },
      { projection: { studioId: 1, date: 1, startMin: 1, endMin: 1 } },
    )
    .toArray();
  const byDay = Map.groupBy(found, (booking) => `${booking.studioId} ${booking.date}`);
  return (studioId: ObjectId, date: string): TimeRange[] => byDay.get(`${studioId} ${date}`) ?? [];
}

/** Ids of the matching studios that still have a free time on `date`. */
async function freeOn(filter: Filter<Studio>, date: string, now: Moment) {
  const candidates = await studios
    .find(
      { $and: [filter, { [`weeklyHours.${weekdayOf(date)}`]: { $ne: null } }] },
      {
        projection: {
          weeklyHours: 1,
          unavailableDates: 1,
          advanceWindowDays: 1,
          minHours: 1,
          maxHours: 1,
        },
      },
    )
    .toArray();
  const busy = await busyTimes(candidates.map((studio) => studio._id), date, date);
  return candidates
    .filter((s) => freeStarts(s, date, s.minHours, busy(s._id, date), now).length > 0)
    .map((studio) => studio._id);
}

/** How full the next 7 days are. */
function availability(studio: Studio, busy: (date: string) => TimeRange[], now: Moment) {
  let free = 0;
  for (let day = 0; day < 7; day++) {
    const date = addDays(now.date, day);
    free += freeStarts(studio, date, studio.minHours, busy(date), now).length;
  }
  if (free === 0) return "full";
  return free <= 6 ? "limited" : "available";
}

/** What a studio card needs. */
function card(studio: Studio) {
  return {
    id: studio._id.toString(),
    name: studio.name,
    tagline: studio.tagline,
    category: studio.category,
    city: studio.city,
    area: studio.area,
    capacity: studio.capacity,
    hourlyRate: studio.hourlyRate,
    securityDeposit: studio.securityDeposit,
    rating: studio.rating,
    reviewCount: studio.reviewCount,
    image: studio.images[0] ?? null,
    status: studio.status,
  };
}

/** Cards that also say how full each studio is, in the same order. */
export async function cards(found: Studio[], now = nowInDhaka()) {
  const busy = await busyTimes(found.map((s) => s._id), now.date, addDays(now.date, 6));
  return found.map((studio) => ({
    ...card(studio),
    availability: availability(studio, (date) => busy(studio._id, date), now),
  }));
}

/** Everything about a studio. The exact address is only for the owner. */
function full(studio: Studio, isOwner: boolean) {
  const { _id, address, bookingTurns: _turns, ...rest } = studio;
  return { id: _id.toString(), ...rest, ...(isOwner ? { address } : {}) };
}

export const studiosRouter = Router();

studiosRouter.get("/", async (req, res) => {
  const query = check(studioSearch, req.query);
  const now = nowInDhaka();
  let filter = searchFilter(query);
  if (query.date) filter = { _id: { $in: await freeOn(filter, query.date, now) } };

  const [found, total] = await Promise.all([
    studios
      .find(filter)
      .sort(ORDER[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    studios.countDocuments(filter),
  ]);
  res.json({
    studios: await cards(found, now),
    total,
    page: query.page,
    pages: Math.ceil(total / query.limit),
  });
});

// Must stay above "/:id", or "mine" would be read as an id.
studiosRouter.get("/mine", requireUser, async (req, res) => {
  const mine = await studios
    .find({ ownerId: req.user!.id })
    .sort({ createdAt: -1, _id: 1 })
    .toArray();
  const now = nowInDhaka();
  const waiting = await bookings
    .find(
      {
        hostId: req.user!.id,
        status: "pending",
        $or: [{ date: { $gt: now.date } }, { date: now.date, startMin: { $gt: now.minutes } }],
      },
      { projection: { studioId: 1 } },
    )
    .toArray();
  const counts = Map.groupBy(waiting, (booking) => String(booking.studioId));
  res.json({
    studios: mine.map((studio) => ({
      ...card(studio),
      /** Requests still waiting for an answer. */
      waiting: counts.get(String(studio._id))?.length ?? 0,
    })),
  });
});

/** The studio, if this person may see it. Drafts and archived studios are for their owner. */
export async function visibleStudio(req: Request) {
  const studio = await studios.findOne({ _id: toId(req.params.id, MISSING) });
  const isPublic = studio?.status === "active" || studio?.status === "paused";
  const isOwner = Boolean(studio) && (await findUser(req))?.id === studio?.ownerId;
  if (!studio || !(isPublic || isOwner)) throw new HttpError(404, MISSING);
  return { studio, isOwner };
}

/** Times that are already booked. Never says by whom. */
studiosRouter.get("/:id/availability", async (req, res) => {
  const { studio } = await visibleStudio(req);
  const now = nowInDhaka();
  res.json({ now, booked: await busyFrom(studio._id, now.date) });
});

studiosRouter.get("/:id", async (req, res) => {
  const { studio, isOwner } = await visibleStudio(req);
  const [host, found] = await Promise.all([
    accounts.findOne({ _id: new ObjectId(studio.ownerId) }),
    reviews.find({ studioId: studio._id }).sort({ date: -1, _id: 1 }).limit(20).toArray(),
  ]);
  res.json({
    studio: full(studio, isOwner),
    // Never the host's email: this page is public.
    host: {
      name: host?.name ?? "StudioSpace host",
      image: host?.image ?? null,
      bio: host?.bio ?? null,
      memberSince: host?.createdAt ?? studio.createdAt,
    },
    reviews: found.map(({ _id, studioId: _studioId, ...review }) => ({
      id: _id.toString(),
      ...review,
    })),
  });
});

studiosRouter.post("/", requireUser, async (req, res) => {
  const details = check(studioDetails, req.body ?? {});
  await checkCategory(details.category);
  await limitUse(`studios:${req.user!.id}`, 60, 60);
  const now = new Date();
  const studio: Studio = {
    _id: new ObjectId(),
    // Always the signed-in person, whatever the browser sends.
    ownerId: req.user!.id,
    ...details,
    rating: 0,
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await studios.insertOne(studio);
  res.status(201).json({ studio: full(studio, true) });
});

studiosRouter.patch("/:id", requireUser, async (req, res) => {
  const mine = { _id: toId(req.params.id, MISSING), ownerId: req.user!.id };
  const studio = await studios.findOne(mine);
  if (!studio) throw new HttpError(404, MISSING);

  // Check the whole studio as it will be, so a change can't leave it half finished.
  const before = Object.fromEntries(STUDIO_FIELDS.map((field) => [field, studio[field]]));
  const details = check(studioDetails, { ...before, ...req.body });
  if (details.category !== studio.category) await checkCategory(details.category);
  const changed = Object.fromEntries(
    STUDIO_FIELDS.filter((field) => field in (req.body ?? {})).map((f) => [f, details[f]]),
  );
  const updated = await studios.findOneAndUpdate(
    mine,
    { $set: { ...changed, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw new HttpError(404, MISSING);
  res.json({ studio: full(updated, true) });
});

studiosRouter.delete("/:id", requireUser, async (req, res) => {
  const mine = { _id: toId(req.params.id, MISSING), ownerId: req.user!.id };
  const now = nowInDhaka();

  // In one step, so a booking can't be confirmed while the studio is being removed.
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const studio = await studios.findOneAndDelete(mine, { session });
      if (!studio) throw new HttpError(404, MISSING);

      const studioId = studio._id;
      const upcoming = await bookings.findOne(
        {
          studioId,
          status: "confirmed",
          $or: [{ date: { $gt: now.date } }, { date: now.date, endMin: { $gt: now.minutes } }],
        },
        { session },
      );
      if (upcoming) {
        throw new HttpError(
          409,
          "This studio has upcoming confirmed bookings, so it can't be deleted yet. You can pause or archive it instead.",
        );
      }
      await bookings.updateMany(
        { studioId, status: "pending" },
        {
          $set: {
            status: "cancelled",
            closedReason: "The host removed this studio.",
            updatedAt: new Date(),
          },
        },
        { session },
      );
      await reviews.deleteMany({ studioId }, { session });
      await favorites.deleteMany({ studioId }, { session });
    }),
  );
  res.json({ ok: true });
});
