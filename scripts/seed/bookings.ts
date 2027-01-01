/** Sample bookings, placed around today so that there is always something to see. */
import { ObjectId } from "mongodb";
import { accounts, bookings, studios, type Booking } from "../../src/collections.js";
import { addDays, freeStarts, nowInDhaka } from "../../src/schedule.js";

interface SampleBooking {
  /** Which sample host asks, by number. */
  creator: number;
  /** The studio's number in the sample data. */
  studio: number;
  /** Days from today. The next open day is used. */
  day: number;
  hours: number;
  status: Booking["status"];
  message: string;
}

const SAMPLE_BOOKINGS: SampleBooking[] = [
  // So that Explore has some busy times
  { creator: 9, studio: 3, day: 2, hours: 4, status: "confirmed", message: "Interview filming with two cameras." },
  { creator: 2, studio: 5, day: 2, hours: 3, status: "confirmed", message: "Band rehearsal." },
];

/** Saves the sample bookings. `ids` turns a number into a sample record's fixed id. */
export async function saveSampleBookings(
  ids: (kind: "host" | "studio" | "booking", number: number) => ObjectId,
  hostIds: string[],
) {
  const sampleIds = SAMPLE_BOOKINGS.map((_, i) => ids("booking", i + 1));
  await bookings.deleteMany({ hostId: { $in: hostIds }, creatorId: { $in: hostIds } });

  const today = nowInDhaka().date;
  for (const [i, sample] of SAMPLE_BOOKINGS.entries()) {
    const creatorId = String(ids("host", sample.creator));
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
