import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { startServer, type TestServer } from "./helpers.js";
import { addStudio } from "./studio-samples.js";

let server: TestServer;
let seeding: typeof import("../scripts/seed/seed.js");

before(async () => {
  server = await startServer();
  seeding = await import("../scripts/seed/seed.js");
});
after(() => server.stop());

const counts = async () =>
  Object.fromEntries(
    await Promise.all(
      ["user", "account", "studios", "reviews", "bookings"].map(
        async (name) => [name, await server.db.collection(name).countDocuments()] as const,
      ),
    ),
  );

test("seeding twice changes nothing, and leaves real people's data alone", async () => {
  await seeding.seed();
  assert.equal(await seeding.hasRealData(), false);
  const real = await server.person("Real Person");
  const { id } = await addStudio(real, { name: "A Real Studio" });
  assert.equal(await seeding.hasRealData(), true);
  const first = await counts();
  const list = await (await server.send("GET", "/api/studios?limit=48")).json();

  await seeding.seed();
  assert.deepEqual(await counts(), first);
  assert.deepEqual(await (await server.send("GET", "/api/studios?limit=48")).json(), list);
  assert.ok(list.total >= 13);
  assert.equal((await real.get(`/api/studios/${id}`)).status, 200);
});

test("every sample studio follows the studio rules and has matching reviews", async () => {
  const { studioDetails, STUDIO_FIELDS } = await import("../src/studio-rules.js");
  for (const studio of await server.db.collection("studios").find().toArray()) {
    studioDetails.parse(Object.fromEntries(STUDIO_FIELDS.map((f) => [f, studio[f]])));
    const reviews = await server.db.collection("reviews").countDocuments({ studioId: studio._id });
    assert.equal(studio.reviewCount, reviews, studio.name);
  }
});

test("sample bookings follow the booking rules and never overlap", async () => {
  const all = await server.db.collection("bookings").find().toArray();
  assert.equal(all.length, 2);
  for (const booking of all) {
    const studio = await server.db.collection("studios").findOne({ _id: booking.studioId });
    assert.equal(booking.hostId, studio!.ownerId);
    assert.notEqual(booking.creatorId, booking.hostId);
    assert.equal(booking.total, booking.hourlyRate * booking.hours);
    assert.equal(booking.endMin - booking.startMin, booking.hours * 60);
    assert.ok(booking.hours >= studio!.minHours && booking.hours <= studio!.maxHours);
    const clash = await server.db.collection("bookings").countDocuments({
      _id: { $ne: booking._id },
      studioId: booking.studioId,
      date: booking.date,
      status: "confirmed",
      startMin: { $lt: booking.endMin },
      endMin: { $gt: booking.startMin },
    });
    if (booking.status === "confirmed") assert.equal(clash, 0);
  }
});

test("the seed refuses the live site and online databases", async () => {
  const place = {
    siteUrl: "http://localhost:3000",
    isHosted: false,
    databaseHosts: ["127.0.0.1"],
    mayUseOnlineDatabase: false,
  };
  const online = { ...place, databaseHosts: ["cluster0.example.mongodb.net"] };
  assert.equal(seeding.refusal(place), null);
  assert.ok(seeding.refusal({ ...place, isHosted: true }));
  assert.ok(seeding.refusal({ ...place, siteUrl: "https://studiospace.example" }));
  assert.ok(seeding.refusal(online));
  assert.equal(seeding.refusal({ ...online, mayUseOnlineDatabase: true }), null);
  assert.ok(seeding.refusal({ ...online, mayUseOnlineDatabase: true, isHosted: true }));

  // The real command stops too, before it changes anything.
  const before = await counts();
  await assert.rejects(
    promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/seed.ts"], {
      env: { ...process.env, NODE_ENV: "production" },
    }),
    /looks like the live site/,
  );
  assert.deepEqual(await counts(), before);
});
