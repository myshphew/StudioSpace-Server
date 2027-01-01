import { hashPassword } from "better-auth/crypto";
import { ObjectId } from "mongodb";
import {
  accounts,
  bookings,
  createIndexes,
  reviews,
  studios,
  type Studio,
} from "../../src/collections.js";
import { client, db } from "../../src/db.js";
import { fillLists } from "../../src/lists.js";
import type { StudioDetails } from "../../src/studio-rules.js";
import { TEST_LOGIN_EMAIL } from "../../src/test-login.js";
import { saveSampleBookings } from "./bookings.js";
import { SAMPLE_STUDIOS, TEST_ACCOUNT_REVIEWS, TEST_ACCOUNT_STUDIOS } from "./studios.js";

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
  const test = await accounts.findOne({ email: TEST_LOGIN_EMAIL });
  const known = [...HOST_IDS.map(String), ...(test ? [String(test._id)] : [])];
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

/** Makes the test account, or puts it back in order after strangers have used it. */
async function resetTestAccount(password: string) {
  const now = new Date();
  await accounts.updateOne(
    { email: TEST_LOGIN_EMAIL },
    {
      $set: {
        name: "Demo Account",
        image: null,
        location: "Mirpur, Dhaka",
        bio: "The shared test account. Look around, add a studio, send a request: it's all sample data.",
        updatedAt: now,
      },
      $setOnInsert: { emailVerified: false, createdAt: day("2026-01-10") },
    },
    { upsert: true },
  );
  const { _id } = (await accounts.findOne({ email: TEST_LOGIN_EMAIL }))!;
  await db.collection("account").updateOne(
    { userId: _id, providerId: "credential" },
    {
      $set: { password: await hashPassword(password), updatedAt: now },
      $setOnInsert: { accountId: String(_id), createdAt: now },
    },
    { upsert: true },
  );
  // Everyone still logged in with the old password has to log in again.
  await db.collection("session").deleteMany({ userId: _id });
  return String(_id);
}

/** Removes studios that people added while trying out the test account. */
async function removeExtraStudios(ownerId: string, keep: ObjectId[]) {
  const extra = await studios
    .find({ ownerId, _id: { $nin: keep } }, { projection: { _id: 1 } })
    .toArray();
  const ids = extra.map((studio) => studio._id);
  await studios.deleteMany({ _id: { $in: ids } });
  await bookings.updateMany(
    { studioId: { $in: ids }, status: { $in: ["pending", "confirmed"] } },
    {
      $set: {
        status: "cancelled",
        closedReason: "The host removed this studio.",
        updatedAt: new Date(),
      },
    },
  );
}

export async function seed(testPassword: string) {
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

  const testId = await resetTestAccount(testPassword);
  const mine: ObjectId[] = [];
  for (const [i, studio] of TEST_ACCOUNT_STUDIOS.entries()) {
    const about = studio.status === "draft" ? [] : TEST_ACCOUNT_REVIEWS;
    mine.push(await saveStudio(50 + i, testId, studio, about, day(`2026-0${i + 2}-10`)));
  }
  await removeExtraStudios(testId, mine);
  await saveSampleBookings(testId, sampleId, HOST_IDS.map(String));

  return { studios: SAMPLE_STUDIOS.length + mine.length, hosts: SAMPLE_STUDIOS.length };
}
