import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { ObjectId } from "mongodb";
import { startServer, type Person, type TestServer } from "./helpers.js";
import { addStudio, STUDIO } from "./studio-samples.js";

let server: TestServer;
let host: Person;
let other: Person;
let addDays: (date: string, days: number) => string;
let today: string;

before(async () => {
  server = await startServer();
  const schedule = await import("../src/schedule.js");
  addDays = schedule.addDays;
  today = schedule.nowInDhaka().date;
  [host, other] = [await server.person("Hasan Host"), await server.person("Opu Other")];
});
after(() => server.stop());

/** Saves a booking directly, to test what it blocks. */
const saveBooking = (studioId: string, changes: Record<string, unknown>) =>
  server.db.collection("bookings").insertOne({
    reference: randomUUID(),
    studioId: new ObjectId(studioId),
    creatorId: other.id,
    hostId: host.id,
    date: addDays(today, 3),
    startMin: 9 * 60,
    endMin: 21 * 60,
    status: "confirmed",
    ...changes,
  });

const list = async (query = "") => {
  const res = await server.send("GET", `/api/studios${query}`);
  assert.equal(res.status, 200, query);
  return res.json();
};
const names = async (query: string) =>
  (await list(query)).studios.map((studio: { name: string }) => studio.name);

test("adding, changing and deleting a studio needs a login", async () => {
  const { id } = await addStudio(host, { name: "Login Test" });
  for (const [method, path, body] of [
    ["POST", "/api/studios", STUDIO],
    ["PATCH", `/api/studios/${id}`, { name: "Changed" }],
    ["DELETE", `/api/studios/${id}`, undefined],
    ["GET", "/api/studios/mine", undefined],
  ] as const) {
    assert.equal((await server.send(method, path, body)).status, 401, `${method} ${path}`);
  }
  assert.equal((await host.delete(`/api/studios/${id}`)).status, 200);
});

test("a host adds a studio and it is theirs, with no rating yet", async () => {
  const res = await host.post("/api/studios", STUDIO);
  assert.equal(res.status, 201);
  const { studio } = await res.json();
  assert.equal(studio.ownerId, host.id);
  assert.deepEqual([studio.rating, studio.reviewCount], [0, 0]);

  const mine = await (await host.get("/api/studios/mine")).json();
  assert.deepEqual(mine.studios.map((s: { id: string }) => s.id), [studio.id]);
  assert.deepEqual((await (await other.get("/api/studios/mine")).json()).studios, []);
  await host.delete(`/api/studios/${studio.id}`);
});

test("bad studio details are refused, with the field that is wrong", async () => {
  const wrong: [string, Record<string, unknown>][] = [
    ["name", { name: "A" }],
    ["name", { name: { $ne: null } }],
    ["hourlyRate", { hourlyRate: 0 }],
    ["hourlyRate", { hourlyRate: "40" }],
    ["hourlyRate", { hourlyRate: 12.5 }],
    ["capacity", { capacity: 501 }],
    ["category", { category: "garage" }],
    ["maxHours", { minHours: 5, maxHours: 2 }],
    ["images", { images: [] }],
    ["images", { images: ["https://evil.example/photo.jpg"] }],
    ["unavailableDates", { unavailableDates: ["2027-02-30"] }],
    ["weeklyHours", { weeklyHours: { ...STUDIO.weeklyHours, "1": { open: "20:00", close: "09:00" } } }],
    ["weeklyHours", { weeklyHours: Object.fromEntries(Object.keys(STUDIO.weeklyHours).map((d) => [d, null])) }],
    ["ownerId", { ownerId: other.id }],
    ["rating", { rating: 5 }],
  ];
  for (const [field, changes] of wrong) {
    const res = await host.post("/api/studios", { ...STUDIO, ...changes });
    const body = await res.json();
    assert.equal(res.status, 400, `${field}: ${JSON.stringify(changes)}`);
    assert.ok(body.fields[field], `${field} missing in ${JSON.stringify(body)}`);
  }
  assert.equal((await host.post("/api/studios")).status, 400);
  assert.equal(await server.db.collection("studios").countDocuments(), 0);
});

test("drafts and archived studios are only for their owner", async () => {
  // A draft may be unfinished.
  const { id } = await addStudio(host, { name: "Secret Draft", status: "draft", images: [], area: "" });
  assert.equal((await server.send("GET", `/api/studios/${id}`)).status, 404);
  assert.equal((await other.get(`/api/studios/${id}`)).status, 404);
  assert.equal((await host.get(`/api/studios/${id}`)).status, 200);
  assert.deepEqual(await names("?search=secret"), []);

  // It can't go live before it is finished.
  assert.equal((await host.patch(`/api/studios/${id}`, { status: "active" })).status, 400);
  const finish = { status: "active", area: "Banani", images: STUDIO.images };
  assert.equal((await host.patch(`/api/studios/${id}`, finish)).status, 200);
  assert.deepEqual(await names("?search=secret"), ["Secret Draft"]);

  // Paused: off the list, but the link still works. Archived: gone for others.
  await host.patch(`/api/studios/${id}`, { status: "paused" });
  assert.deepEqual(await names("?search=secret"), []);
  assert.equal((await server.send("GET", `/api/studios/${id}`)).status, 200);
  await host.patch(`/api/studios/${id}`, { status: "archived" });
  assert.equal((await server.send("GET", `/api/studios/${id}`)).status, 404);
  await host.delete(`/api/studios/${id}`);
});

test("only the owner can change or delete a studio", async () => {
  const { id } = await addStudio(host);
  const before = await (await host.get(`/api/studios/${id}`)).json();
  assert.equal((await other.patch(`/api/studios/${id}`, { name: "Mine now" })).status, 404);
  assert.equal((await other.delete(`/api/studios/${id}`)).status, 404);
  assert.deepEqual(await (await host.get(`/api/studios/${id}`)).json(), before);

  const res = await host.patch(`/api/studios/${id}`, { name: "  New Name  ", hourlyRate: 55 });
  assert.equal(res.status, 200);
  const { studio } = await res.json();
  assert.deepEqual([studio.name, studio.hourlyRate, studio.area], ["New Name", 55, "Banani"]);

  for (const changes of [{ ownerId: other.id }, { rating: 5 }, { reviewCount: 9 }, { hourlyRate: -1 }, { maxHours: 1 }]) {
    assert.equal((await host.patch(`/api/studios/${id}`, changes)).status, 400);
  }
  assert.equal((await host.delete(`/api/studios/${id}`)).status, 200);
  assert.equal((await host.get(`/api/studios/${id}`)).status, 404);
  assert.equal((await host.delete(`/api/studios/${id}`)).status, 404);
});

test("the public page shows the host, but no email or exact address", async () => {
  const { id } = await addStudio(host);
  const res = await server.send("GET", `/api/studios/${id}`);
  const text = await res.text();
  const body = JSON.parse(text);
  assert.equal(body.host.name, host.name);
  assert.ok(!text.includes(host.email), "the host's email must stay private");
  assert.ok(!text.includes("House 7"), "the exact address must stay private");
  assert.equal((await (await host.get(`/api/studios/${id}`)).json()).studio.address, STUDIO.address);

  for (const wrong of ["abc", "0".repeat(24), "%7B%7D"]) {
    assert.equal((await server.send("GET", `/api/studios/${wrong}`)).status, 404, wrong);
  }
  await host.delete(`/api/studios/${id}`);
});

test("the list can be searched, filtered, sorted and limited", async () => {
  const made = [
    await addStudio(host, { name: "Cheap Podcast", category: "podcast", hourlyRate: 15, capacity: 3, area: "Uttara", amenities: ["Wi-Fi"] }),
    await addStudio(host, { name: "Middle Photo", hourlyRate: 40 }),
    await addStudio(host, { name: "Dear Film (big)", category: "film", hourlyRate: 120, capacity: 25, equipment: ["Green screen"] }),
  ];
  const studios = server.db.collection("studios");
  await studios.updateOne({ name: "Middle Photo" }, { $set: { rating: 4.9, reviewCount: 3 } });
  await studios.updateOne({ name: "Dear Film (big)" }, { $set: { rating: 4.5, reviewCount: 9 } });

  assert.deepEqual(await names("?sort=price-asc"), ["Cheap Podcast", "Middle Photo", "Dear Film (big)"]);
  assert.deepEqual(await names("?sort=price-desc&limit=1"), ["Dear Film (big)"]);
  assert.deepEqual(await names("?sort=rating&limit=2"), ["Middle Photo", "Dear Film (big)"]);
  assert.deepEqual(await names("?sort=newest&limit=1"), ["Dear Film (big)"]);
  assert.deepEqual(await names("?sort=recommended&limit=1"), ["Dear Film (big)"]);
  assert.deepEqual(await names("?category=podcast"), ["Cheap Podcast"]);
  assert.deepEqual(await names("?category=garage"), []);
  assert.deepEqual(await names("?search=photo middle"), ["Middle Photo"]);
  assert.deepEqual(await names("?search=(big)"), ["Dear Film (big)"]);
  assert.deepEqual(await names("?search=.*"), []);
  assert.deepEqual(await names("?location=uttara, dhaka"), ["Cheap Podcast"]);
  assert.deepEqual(await names("?maxPrice=40&sort=price-asc"), ["Cheap Podcast", "Middle Photo"]);
  assert.deepEqual(await names("?minCapacity=20"), ["Dear Film (big)"]);
  assert.deepEqual(await names("?minRating=4.8"), ["Middle Photo"]);
  assert.deepEqual(await names("?amenities=wi-fi,green%20screen"), ["Dear Film (big)"]);
  assert.equal((await names("?category=&search=")).length, 3);

  const second = await list("?sort=price-asc&limit=2&page=2");
  assert.deepEqual([second.total, second.pages, second.studios.length], [3, 2, 1]);

  for (const bad of ["?category=Garage!", "?sort=best", "?limit=0", "?limit=500", "?maxPrice=x", "?date=2027-13-01", "?category[$ne]=x&category=film&category=art"]) {
    assert.equal((await server.send("GET", `/api/studios${bad}`)).status, 400, bad);
  }
  for (const { id } of made) await host.delete(`/api/studios/${id}`);
});

test("the date filter leaves out closed, full and too distant days", async () => {
  const day = addDays(today, 3);
  const open = await addStudio(host, { name: "Open" });
  const closed = await addStudio(host, { name: "Closed Day", unavailableDates: [day] });
  const full = await addStudio(host, { name: "Full Day" });
  const short = await addStudio(host, { name: "Short Window", advanceWindowDays: 7 });
  await saveBooking(full.id, { date: day });
  await saveBooking(open.id, { date: day, status: "pending" });

  assert.deepEqual((await names(`?date=${day}`)).sort(), ["Open", "Short Window"]);
  assert.equal((await names(`?date=${addDays(today, 4)}`)).length, 4);
  assert.ok(!(await names(`?date=${addDays(today, 20)}`)).includes("Short Window"));
  assert.deepEqual(await names(`?date=${addDays(today, -1)}`), []);

  await server.db.collection("bookings").deleteMany({});
  for (const { id } of [open, closed, full, short]) await host.delete(`/api/studios/${id}`);
});

test("upcoming confirmed bookings stop a studio from being deleted", async () => {
  const { id } = await addStudio(host);
  const confirmed = await saveBooking(id, {});
  const pending = await saveBooking(id, { status: "pending", date: addDays(today, 4) });
  await saveBooking(id, { date: addDays(today, -2) });

  assert.equal((await host.delete(`/api/studios/${id}`)).status, 409);
  assert.equal((await host.get(`/api/studios/${id}`)).status, 200);

  const bookings = server.db.collection("bookings");
  await bookings.updateOne({ _id: confirmed.insertedId }, { $set: { status: "cancelled" } });
  assert.equal((await host.delete(`/api/studios/${id}`)).status, 200);
  const closed = await bookings.findOne({ _id: pending.insertedId });
  assert.deepEqual([closed?.status, closed?.closedReason], ["cancelled", "The host removed this studio."]);
});
