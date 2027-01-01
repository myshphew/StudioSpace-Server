import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { startServer, type TestServer } from "./helpers.js";
import { addStudio } from "./studio-samples.js";

const TEST_PASSWORD = "Sample-Login1";

let server: TestServer;
let seeding: typeof import("../scripts/seed/seed.js");

before(async () => {
  server = await startServer({ TEST_LOGIN_PASSWORD: TEST_PASSWORD });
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

test("the test login says when it isn't set up", async () => {
  assert.equal((await server.send("POST", "/api/test-login")).status, 503);
});

test("seeding twice changes nothing, and leaves real people's data alone", async () => {
  const real = await server.person("Real Person");
  const { id } = await addStudio(real, { name: "A Real Studio" });
  await seeding.seed(TEST_PASSWORD);
  const first = await counts();
  const list = await (await server.send("GET", "/api/studios?limit=48")).json();

  await seeding.seed(TEST_PASSWORD);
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
  assert.ok(all.length >= 8);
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

test("seeding cancels what strangers booked with the test account", async () => {
  const host = await server.person("Patient Host");
  const studio = await addStudio(host);
  const login = await server.send("POST", "/api/test-login");
  const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const { addDays, nowInDhaka } = await import("../src/schedule.js");
  const date = addDays(nowInDhaka().date, 2);
  const asked = await server.send(
    "POST",
    "/api/bookings",
    { studioId: studio.id, date, startMin: 600, hours: 2 },
    { cookie },
  );
  assert.equal(asked.status, 201);
  await seeding.seed(TEST_PASSWORD);
  const { bookings } = await (await host.get("/api/bookings/requests")).json();
  assert.equal(bookings.length, 1);
  assert.equal(bookings[0].status, "cancelled");
  assert.match(bookings[0].closedReason, /reset/);
});

test("the test login works, and seeding again resets the account", async () => {
  const logIn = async () => {
    const res = await server.send("POST", "/api/test-login");
    assert.equal(res.status, 200);
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  };
  const cookie = await logIn();
  const mine = async (cookies: string) =>
    (await (await server.send("GET", "/api/studios/mine", undefined, { cookie: cookies })).json())
      .studios as { id: string; name: string }[];

  const original = await mine(cookie);
  assert.equal(original.length, 2);
  const [studio] = original;
  await server.send("PATCH", `/api/studios/${studio!.id}`, { name: "Changed by a stranger" }, { cookie });
  await server.send("DELETE", `/api/studios/${original[1]!.id}`, undefined, { cookie });

  await seeding.seed(TEST_PASSWORD);
  assert.deepEqual(await mine(await logIn()), original);
  // The old login has stopped working for changes.
  const old = await server.send("PATCH", `/api/studios/${studio!.id}`, { name: "Again" }, { cookie });
  assert.equal(old.status, 401);
  assert.equal(await seeding.hasRealData(), true);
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
