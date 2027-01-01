/** Sample bookings, placed around today so that there is always something to see. */
import { ObjectId } from "mongodb";
import { accounts, bookings, studios, type Booking } from "../../src/collections.js";
import { addDays, freeStarts, nowInDhaka } from "../../src/schedule.js";

interface SampleBooking {
  /** Who asks: the test account, or a sample host by number. */
  creator: "test" | number;
  /** The studio's number in the sample data. The test account's own studio is 50. */
  studio: number;
  /** Days from today. The next open day is used. */
  day: number;
  hours: number;
  status: Booking["status"];
  message: string;
}

const SAMPLE_BOOKINGS: SampleBooking[] = [
  // The test account as a creator
  { creator: "test", studio: 1, day: 6, hours: 3, status: "confirmed", message: "Portraits of a small team, five people. We bring our own camera." },
  { creator: "test", studio: 4, day: 9, hours: 2, status: "pending", message: "Recording the first two episodes of a podcast about street food." },
  { creator: "test", studio: 7, day: -12, hours: 4, status: "confirmed", message: "Rehearsal before a wedding show." },
  { creator: "test", studio: 2, day: -5, hours: 2, status: "declined", message: "Product photos for an online shop." },
  // Requests for the test account's own studio
  { creator: 3, studio: 50, day: 3, hours: 2, status: "pending", message: "Headshots for three actors. Is the white corner free of furniture?" },
  { creator: 5, studio: 50, day: 4, hours: 3, status: "pending", message: "Photos of handmade ceramics, about twenty pieces." },
  { creator: 8, studio: 50, day: 8, hours: 2, status: "confirmed", message: "Album cover photos with one musician." },
  { creator: 6, studio: 50, day: -9, hours: 4, status: "confirmed", message: "Catalogue photos for a friend's clothing brand." },
  // Two sample people, so that Explore has some busy times
  { creator: 9, studio: 3, day: 2, hours: 4, status: "confirmed", message: "Interview filming with two cameras." },
  { creator: 2, studio: 5, day: 2, hours: 3, status: "confirmed", message: "Band rehearsal." },
];

const WHY_REMOVED = "The test account was reset.";

/**
 * Saves the sample bookings and clears what strangers booked with the test
 * account. `ids` turns a number into a sample record's fixed id.
 */
export async function saveSampleBookings(
  testId: string,
  ids: (kind: "host" | "studio" | "booking", number: number) => ObjectId,
  hostIds: string[],
) {
  const sampleIds = SAMPLE_BOOKINGS.map((_, i) => ids("booking", i + 1));
  const known = [testId, ...hostIds];
  await bookings.deleteMany({ hostId: { $in: known }, creatorId: { $in: known } });
  // A real host keeps the record, but nobody is coming.
  await bookings.updateMany(
    { creatorId: testId, status: { $in: ["pending", "confirmed"] } },
    { $set: { status: "cancelled", closedReason: WHY_REMOVED, updatedAt: new Date() } },
  );

  const today = nowInDhaka().date;
  for (const [i, sample] of SAMPLE_BOOKINGS.entries()) {
    const creatorId = sample.creator === "test" ? testId : String(ids("host", sample.creator));
    const [studio, creator] = await Promise.all([
      studios.findOne({ _id: ids("studio", sample.studio) }),
      accounts.findOne({ _id: new ObjectId(creatorId) }),
    ]);
    if (!studio || !creator) throw new Error(`Sample booking ${i + 1} has no studio or creator.`);

    const time = await findTime(studio, addDays(today, sample.day), sample.hours);
    if (!time) continue;
    const asked = new Date(Date.parse(`${addDays(time.date, -7)}T08:00:00Z`) + i * 60_000);
    const createdAt = new Date(Math.min(asked.getTime(), Date.parse(`${today}T00:00:00Z`)));
    await bookings.insertOne({
      _id: sampleIds[i]!,
      reference: `SS-SAMPLE${String(i + 1).padStart(2, "0")}`,
      studioId: studio._id,
      ...time,
      hours: sample.hours,
      message: sample.message,
      studioName: studio.name,
      studioImage: studio.images[0] ?? null,
      studioArea: `${studio.area}, ${studio.city}`,
      hostId: studio.ownerId,
      creatorId,
      creatorName: creator.name,
      creatorEmail: creator.email,
      hourlyRate: studio.hourlyRate,
      securityDeposit: studio.securityDeposit,
      total: studio.hourlyRate * sample.hours,
      status: sample.status,
      createdAt,
      updatedAt: createdAt,
    });
  }
}

/** The first free afternoon time on or after a date, so samples never clash with real bookings. */
async function findTime(studio: Parameters<typeof freeStarts>[0] & { _id: ObjectId }, from: string, hours: number) {
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i);
    const busy = await bookings
      .find({ studioId: studio._id, date, status: "confirmed" })
      .toArray();
    // As seen the day before, so this also works for days in the past.
    const starts = freeStarts(studio, date, hours, busy, { date: addDays(date, -1), minutes: 0 });
    const startMin = starts.find((start) => start >= 12 * 60) ?? starts[0];
    if (startMin !== undefined) return { date, startMin, endMin: startMin + hours * 60 };
  }
  return null;
}
