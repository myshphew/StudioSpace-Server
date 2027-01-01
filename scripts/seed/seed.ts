import { ObjectId } from "mongodb";
import {
  accounts,
  bookings,
  createIndexes,
  reviews,
  studios,
  type Studio,
} from "../../src/collections.js";
import { client } from "../../src/db.js";
import { fillLists } from "../../src/lists.js";
import type { StudioDetails } from "../../src/studio-rules.js";
import { saveSampleBookings } from "./bookings.js";
import { SAMPLE_STUDIOS } from "./studios.js";

/**
 * Sample records always get the same ids. Running the seed again therefore puts
 * them back as they were, instead of adding copies.
 */
const sampleId = (kind: "host" | "studio" | "review" | "booking", number: number) =>
  new ObjectId({ host: "a", studio: "b", review: "c", booking: "d" }[kind] + String(number).padStart(23, "0"));

const HOST_IDS = SAMPLE_STUDIOS.map((_, i) => sampleId("host", i + 1));

const day = (date: string) => new Date(`${date}T06:00:00Z`);

const LOCAL = ["localhost", "127.0.0.1", "[::1]", "::1"];

/** Why the seed must not run here, or null when it may. */
export function refusal(place: {
  siteUrl: string;
  isHosted: boolean;
  databaseHosts: string[];
  mayUseOnlineDatabase: boolean;
}) {
  if (place.isHosted || !LOCAL.includes(new URL(place.siteUrl).hostname)) {
    return "This looks like the live site. Sample data is only for your own computer.";
  }
  const isOnline = place.databaseHosts.some((host) => !LOCAL.includes(host));
  if (isOnline && !place.mayUseOnlineDatabase) {
    return [
      "MONGODB_URI points at an online database, so nothing was changed.",
      "To use the local one, run `npm run db` and copy its address from .env.example.",
      "To fill a NEW online database before launch: npm run seed -- --new-online-database",
    ].join("\n");
  }
  return null;
}

/** True when other people have already added studios or bookings. */
export async function hasRealData() {
  const known = HOST_IDS.map(String);
  const [studio, booking] = await Promise.all([
    studios.findOne({ ownerId: { $nin: known } }),
    bookings.findOne({ creatorId: { $nin: known } }),
  ]);
  return Boolean(studio ?? booking);
}

async function saveStudio(
  number: number,
  ownerId: string,
  details: StudioDetails,
  about: (typeof SAMPLE_STUDIOS)[number]["reviews"],
  createdAt: Date,
) {
  const _id = sampleId("studio", number);
  const total = about.reduce((sum, review) => sum + review.rating, 0);
  const studio: Omit<Studio, "_id"> = {
    ...details,
    ownerId,
    rating: about.length ? Math.round((total / about.length) * 10) / 10 : 0,
    reviewCount: about.length,
    createdAt,
    updatedAt: createdAt,
  };
  await studios.replaceOne({ _id }, studio, { upsert: true });
  await reviews.deleteMany({ studioId: _id });
  if (about.length > 0) {
    await reviews.insertMany(
      about.map((review, i) => ({
        _id: sampleId("review", number * 100 + i),
        studioId: _id,
        ...review,
      })),
    );
  }
  return _id;
}

export async function seed() {
  await client.connect();
  await createIndexes();
  await fillLists();

  for (const [i, { host, studio, reviews: about }] of SAMPLE_STUDIOS.entries()) {
    const _id = HOST_IDS[i]!;
    await accounts.updateOne(
      { _id },
      {
        $set: {
          name: host.name,
          // Sample hosts have no password, so nobody can log in as them.
          email: host.email,
          emailVerified: false,
          image: null,
          location: `${studio.area}, Dhaka`,
          bio: host.bio,
          createdAt: day(host.since),
          updatedAt: day(host.since),
        },
      },
      { upsert: true },
    );
    await saveStudio(i + 1, String(_id), studio, about, day(host.since));
  }

  await saveSampleBookings(sampleId, HOST_IDS.map(String));

  return { studios: SAMPLE_STUDIOS.length, hosts: SAMPLE_STUDIOS.length };
}
