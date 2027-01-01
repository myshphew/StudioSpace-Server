import { randomInt } from "node:crypto";
import { Router } from "express";
import { ObjectId, type ClientSession, type Filter } from "mongodb";
import { bookingRequest, hasStarted, shownStatus } from "./booking-rules.js";
import { accounts, bookings, studios, type Booking, type Studio } from "./collections.js";
import { client } from "./db.js";
import { HttpError } from "./errors.js";
import { makeInvoice } from "./invoice.js";
import { limitUse } from "./limits.js";
import { requireUser } from "./require-user.js";
import {
  addDays,
  freeStarts,
  isBookableDate,
  nowInDhaka,
  openingHours,
  type Moment,
} from "./schedule.js";
import { check, toId } from "./validate.js";

const NO_STUDIO = "This studio doesn't exist.";
const NO_BOOKING = "This booking doesn't exist.";
const TAKEN = "This time slot is no longer available.";

/** Everyone's lists stop here, so one request can't ask for endless data. */
const MAX_LIST = 500;

/** Without letters and numbers that look alike, for reading out loud. */
const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newReference = () =>
  `SS-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;

/**
 * Marks the studio as busy until this step is saved. MongoDB then runs changes
 * to one studio's bookings in turn, so two of them can't both pass the same
 * check. Deleting the studio also waits for its turn.
 */
async function takeTurn(studioId: ObjectId, session: ClientSession) {
  return studios.findOneAndUpdate(
    { _id: studioId },
    { $inc: { bookingTurns: 1 } },
    { session, returnDocument: "after" },
  );
}

/** Confirmed bookings of a studio that overlap this time. */
const clashing = (time: Pick<Booking, "studioId" | "date" | "startMin" | "endMin">) =>
  ({
    studioId: time.studioId,
    date: time.date,
    status: "confirmed",
    startMin: { $lt: time.endMin },
    endMin: { $gt: time.startMin },
  }) satisfies Filter<Booking>;

/** Answers 400 when the studio's own rules don't allow this time. */
function checkTime(studio: Studio, date: string, startMin: number, hours: number, now: Moment) {
  const problem = (field: string, message: string) =>
    new HttpError(400, message, { [field]: message });

  if (hours < studio.minHours || hours > studio.maxHours) {
    const { minHours: min, maxHours: max } = studio;
    throw problem(
      "hours",
      min === max
        ? `This studio can only be booked for ${min} ${min === 1 ? "hour" : "hours"}.`
        : `Choose ${min} to ${max} hours.`,
    );
  }
  if (!isBookableDate(studio, date, now)) {
    throw problem(
      "date",
      date < now.date
        ? "This date has passed."
        : `This studio can be booked up to ${addDays(now.date, studio.advanceWindowDays)}.`,
    );
  }
  if (!openingHours(studio, date)) throw problem("date", "The studio is closed on this day.");
  if (!freeStarts(studio, date, hours, [], now).includes(startMin)) {
    throw problem(
      "startMin",
      hasStarted({ date, startMin }, now)
        ? "This time has already passed."
        : "This doesn't fit the studio's opening hours. Choose another time.",
    );
  }
}

/** A booking as its creator and its host see it. */
function show(booking: Booking, now: Moment) {
  const { _id, updatedAt: _updatedAt, ...rest } = booking;
  return {
    id: _id.toString(),
    ...rest,
    studioId: booking.studioId.toString(),
    status: shownStatus(booking, now),
  };
}

const newestFirst = { date: -1, startMin: -1, _id: 1 } as const;

export const bookingsRouter = Router();
bookingsRouter.use(requireUser);

bookingsRouter.post("/", async (req, res) => {
  const wanted = check(bookingRequest, req.body ?? {});
  const studioId = toId(wanted.studioId, NO_STUDIO);
  const user = req.user!;
  await limitUse(`bookings:${user.id}`, 30, 60);
  const now = nowInDhaka();

  const booking = await client.withSession((session) =>
    session.withTransaction(async () => {
      const studio = await takeTurn(studioId, session);
      const isOwn = studio?.ownerId === user.id;
      const isPublic = studio?.status === "active" || studio?.status === "paused";
      if (!studio || !(isPublic || isOwn)) throw new HttpError(404, NO_STUDIO);
      if (isOwn) throw new HttpError(403, "You can't book your own studio.");
      if (studio.status !== "active") {
        throw new HttpError(409, "This studio isn't taking booking requests right now.");
      }

      const { date, startMin, hours, message } = wanted;
      checkTime(studio, date, startMin, hours, now);
      const time = { studioId, date, startMin, endMin: startMin + hours * 60 };
      if (await bookings.findOne(clashing(time), { session })) throw new HttpError(409, TAKEN);
      const same = await bookings.findOne(
        { ...time, status: "pending", creatorId: user.id },
        { session },
      );
      if (same) throw new HttpError(409, "You have already asked for this time.");

      const createdAt = new Date();
      const made: Booking = {
        _id: new ObjectId(),
        reference: newReference(),
        ...time,
        hours,
        message,
        studioName: studio.name,
        studioImage: studio.images[0] ?? null,
        studioArea: [studio.area, studio.city].filter(Boolean).join(", "),
        hostId: studio.ownerId,
        // Always the signed-in person, whatever the browser sends.
        creatorId: user.id,
        creatorName: user.name,
        creatorEmail: user.email,
        // Copied, so later price changes don't affect this booking.
        hourlyRate: studio.hourlyRate,
        securityDeposit: studio.securityDeposit,
        total: studio.hourlyRate * hours,
        status: "pending",
        createdAt,
        updatedAt: createdAt,
      };
      await bookings.insertOne(made, { session });
      return made;
    }),
  );
  res.status(201).json({ booking: show(booking, now) });
});

/** The signed-in person's own bookings. Confirmed ones also say where to go and whom to ask. */
bookingsRouter.get("/mine", async (req, res) => {
  const now = nowInDhaka();
  const mine = await bookings
    .find({ creatorId: req.user!.id })
    .sort(newestFirst)
    .limit(MAX_LIST)
    .toArray();

  const confirmed = mine.filter((booking) => booking.status === "confirmed");
  const hostIds = [...new Set(confirmed.map((booking) => booking.hostId))];
  const [places, hosts] = await Promise.all([
    studios
      .find({ _id: { $in: confirmed.map((b) => b.studioId) } }, { projection: { address: 1 } })
      .toArray(),
    accounts
      .find(
        { _id: { $in: hostIds.map((id) => new ObjectId(id)) } },
        { projection: { name: 1, email: 1 } },
      )
      .toArray(),
  ]);
  const addresses = new Map(places.map((place) => [String(place._id), place.address]));
  const people = new Map(hosts.map((host) => [String(host._id), host]));

  res.json({
    bookings: mine.map((booking) => {
      if (booking.status !== "confirmed") return show(booking, now);
      const host = people.get(booking.hostId);
      return {
        ...show(booking, now),
        address: addresses.get(String(booking.studioId)) || null,
        hostName: host?.name ?? null,
        hostEmail: host?.email ?? null,
      };
    }),
  });
});

/** Bookings of the signed-in person's own studios. */
bookingsRouter.get("/requests", async (req, res) => {
  const now = nowInDhaka();
  const found = await bookings
    .find({ hostId: req.user!.id })
    .sort(newestFirst)
    .limit(MAX_LIST)
    .toArray();
  res.json({ bookings: found.map((booking) => show(booking, now)) });
});

const ANSWERED: Record<string, string> = {
  confirmed: "This request is already confirmed.",
  declined: "This request was already declined.",
  cancelled: "This request was cancelled.",
  expired: "The time of this request has passed, so it can't be answered any more.",
  completed: "This booking is already over.",
};

/** Finds a request the host can still answer, or says why there is none. */
async function openRequest(filter: Filter<Booking>, now: Moment, session?: ClientSession) {
  const booking = await bookings.findOne(filter, { session });
  if (!booking) throw new HttpError(404, NO_BOOKING);
  const status = shownStatus(booking, now);
  if (status !== "pending") throw new HttpError(409, ANSWERED[status]!);
  return booking;
}

bookingsRouter.patch("/:id/confirm", async (req, res) => {
  const filter = { _id: toId(req.params.id, NO_BOOKING), hostId: req.user!.id };
  const now = nowInDhaka();

  const booking = await client.withSession((session) =>
    session.withTransaction(async () => {
      const request = await openRequest(filter, now, session);
      if (!(await takeTurn(request.studioId, session))) throw new HttpError(404, NO_STUDIO);
      if (await bookings.findOne(clashing(request), { session })) throw new HttpError(409, TAKEN);
      return bookings.findOneAndUpdate(
        { ...filter, status: "pending" },
        { $set: { status: "confirmed", updatedAt: new Date() } },
        { session, returnDocument: "after" },
      );
    }),
  );
  if (!booking) throw new HttpError(404, NO_BOOKING);
  res.json({ booking: show(booking, now) });
});

bookingsRouter.patch("/:id/decline", async (req, res) => {
  const filter = { _id: toId(req.params.id, NO_BOOKING), hostId: req.user!.id };
  const now = nowInDhaka();
  await openRequest(filter, now);
  // The status is part of the search, in case it changed a moment ago.
  const booking = await bookings.findOneAndUpdate(
    { ...filter, status: "pending" },
    { $set: { status: "declined", updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!booking) throw new HttpError(409, "This request was just answered.");
  res.json({ booking: show(booking, now) });
});

bookingsRouter.patch("/:id/cancel", async (req, res) => {
  const filter = { _id: toId(req.params.id, NO_BOOKING), creatorId: req.user!.id };
  const now = nowInDhaka();
  const found = await bookings.findOne(filter);
  if (!found) throw new HttpError(404, NO_BOOKING);
  if (hasStarted(found, now)) {
    throw new HttpError(409, "The booked time has already started, so it can't be cancelled.");
  }
  const booking = await bookings.findOneAndUpdate(
    { ...filter, status: { $in: ["pending", "confirmed"] } },
    { $set: { status: "cancelled", updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!booking) throw new HttpError(409, "This booking can't be cancelled any more.");
  res.json({ booking: show(booking, now) });
});

/** A PDF for the creator and the host of a confirmed booking, also after the session. */
bookingsRouter.get("/:id/invoice", async (req, res) => {
  const user = req.user!;
  const booking = await bookings.findOne({
    _id: toId(req.params.id, NO_BOOKING),
    $or: [{ creatorId: user.id }, { hostId: user.id }],
  });
  if (!booking) throw new HttpError(404, NO_BOOKING);
  if (booking.status !== "confirmed") {
    throw new HttpError(409, "Only confirmed bookings have an invoice.");
  }
  await limitUse(`invoices:${user.id}`, 60, 60);

  const [studio, host] = await Promise.all([
    studios.findOne({ _id: booking.studioId }, { projection: { address: 1 } }),
    accounts.findOne({ _id: new ObjectId(booking.hostId) }, { projection: { name: 1, email: 1 } }),
  ]);
  const pdf = await makeInvoice(booking, {
    hostName: host?.name ?? null,
    hostEmail: host?.email ?? null,
    address: studio?.address || null,
  });
  res
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="StudioSpace-${booking.reference}.pdf"`,
      "Cache-Control": "private, no-store",
    })
    .send(pdf);
});

/** Used by the studio page: the busy times, without saying who booked them. */
export async function busyFrom(studioId: ObjectId, from: string) {
  return bookings
    .find(
      { studioId, status: "confirmed", date: { $gte: from } },
      { projection: { _id: 0, date: 1, startMin: 1, endMin: 1 } },
    )
    .sort({ date: 1, startMin: 1 })
    .toArray();
}
