import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { ObjectId } from "mongodb";
import { startServer, type Person, type TestServer } from "./helpers.js";
import { addStudio, STUDIO } from "./studio-samples.js";

const TEN = 600;
const hour = (h: number) => h * 60;
const ALL_DAY = { open: "00:00", close: "23:00" };
const DAYS = ["0", "1", "2", "3", "4", "5", "6"] as const;
const everyDay = (hours: unknown) => Object.fromEntries(DAYS.map((day) => [day, hours]));

let app: TestServer;
let host: Person;
let creator: Person;
let other: Person;
let today: string;
let days: (n: number) => string;

before(async () => {
  app = await startServer();
  [host, creator, other] = await Promise.all([
    app.person("Hana Host"),
    app.person("Cleo Creator"),
    app.person("Omar Other"),
  ]);
  const { addDays, nowInDhaka } = await import("../src/schedule.js");
  today = nowInDhaka().date;
  days = (n) => addDays(today, n);
});
after(() => app.stop());
// These tests send far more than one person may send in an hour.
beforeEach(() => app.db.collection("limits").deleteMany({}));

interface Shown {
  id: string;
  status: string;
  [field: string]: unknown;
}

const ask = (who: Person, studioId: string, changes: Record<string, unknown> = {}) =>
  who.post("/api/bookings", { studioId, date: days(1), startMin: TEN, hours: 2, ...changes });

/** Sends a request that has to work. */
async function request(who: Person, studioId: string, changes: Record<string, unknown> = {}) {
  const res = await ask(who, studioId, changes);
  const body = await res.json();
  assert.equal(res.status, 201, JSON.stringify(body));
  return body.booking as Shown;
}
const answer = (who: Person, id: string, what: "confirm" | "decline" | "cancel") =>
  who.patch(`/api/bookings/${id}/${what}`);

async function statusOf(id: string) {
  const { bookings } = await (await host.get("/api/bookings/requests")).json();
  return (bookings as Shown[]).find((booking) => booking.id === id)?.status;
}

async function expectError(res: Response, status: number, words: RegExp) {
  const body = await res.json();
  assert.equal(res.status, status, JSON.stringify(body));
  assert.match(body.error, words);
  return body;
}

test("every booking route answers 401 when signed out", async () => {
  const id = new ObjectId().toString();
  for (const [method, path] of [
    ["POST", ""],
    ["GET", "/mine"],
    ["GET", "/requests"],
    ["GET", `/${id}/invoice`],
    ["PATCH", `/${id}/confirm`],
    ["PATCH", `/${id}/decline`],
    ["PATCH", `/${id}/cancel`],
  ] as const) {
    const res = await app.send(method, `/api/bookings${path}`, method === "GET" ? undefined : {});
    assert.equal(res.status, 401, `${method} ${path}`);
  }
});

test("a request is saved as pending, with the server's price and people", async () => {
  const studio = await addStudio(host, { hourlyRate: 45, securityDeposit: 90 });
  const booking = await request(creator, studio.id, { hours: 3, message: "  Portraits  " });
  assert.equal(booking.status, "pending");
  assert.equal(booking.total, 135);
  assert.equal(booking.hourlyRate, 45);
  assert.equal(booking.securityDeposit, 90);
  assert.equal(booking.endMin, TEN + 180);
  assert.equal(booking.creatorId, creator.id);
  assert.equal(booking.hostId, host.id);
  assert.equal(booking.message, "Portraits");
  assert.match(String(booking.reference), /^SS-[2-9A-Z]{8}$/);

  // A later price change leaves it alone.
  await host.patch(`/api/studios/${studio.id}`, { hourlyRate: 99 });
  const { bookings } = await (await creator.get("/api/bookings/mine")).json();
  assert.equal(bookings.find((b: Shown) => b.id === booking.id).total, 135);
});

test("prices, people and statuses from the browser are refused", async () => {
  const studio = await addStudio(host);
  for (const extra of [
    { total: 1 },
    { hourlyRate: 1 },
    { creatorId: other.id },
    { hostId: creator.id },
    { status: "confirmed" },
  ]) {
    const res = await ask(creator, studio.id, extra);
    const body = await expectError(res, 400, /can't be set/);
    assert.deepEqual(Object.keys(body.fields), Object.keys(extra));
  }
});

test("requests must follow the studio's rules", async () => {
  const studio = await addStudio(host, {
    unavailableDates: [days(3)],
    advanceWindowDays: 14,
    minHours: 2,
    maxHours: 6,
  });
  const cases: [Record<string, unknown>, string, RegExp][] = [
    [{ hours: 1 }, "hours", /2 to 6 hours/],
    [{ hours: 7 }, "hours", /2 to 6 hours/],
    [{ hours: 2.5 }, "hours", /whole number/],
    [{ startMin: hour(8) }, "startMin", /opening hours/],
    [{ startMin: hour(20) }, "startMin", /opening hours/],
    [{ startMin: TEN + 30 }, "startMin", /opening hours/],
    [{ startMin: "600" }, "startMin", /start time/],
    [{ date: days(3) }, "date", /closed/],
    [{ date: days(-1) }, "date", /passed/],
    [{ date: days(15) }, "date", /up to/],
    [{ date: "2027-02-30" }, "date", /date/],
    [{ date: { $gt: "" } }, "date", /date/],
    [{ message: "x".repeat(1001) }, "message", /1,000/],
  ];
  for (const [changes, field, words] of cases) {
    const body = await expectError(await ask(creator, studio.id, changes), 400, words);
    assert.ok(body.fields[field], JSON.stringify(changes));
  }
  // The edges are fine.
  await request(creator, studio.id, { startMin: hour(9), hours: 6 });
  await request(creator, studio.id, { startMin: hour(19), date: days(14) });
});

test("closed weekdays and times that have passed can't be booked", async () => {
  const closed = await addStudio(host, {
    weeklyHours: everyDay(null),
    status: "draft",
  });
  // Opened on every day except the one tomorrow falls on.
  const tomorrow = String(new Date(`${days(1)}T00:00:00Z`).getUTCDay());
  const opened = await host.patch(`/api/studios/${closed.id}`, {
    weeklyHours: { ...everyDay(ALL_DAY), [tomorrow]: null },
    status: "active",
  });
  assert.equal(opened.status, 200);
  await expectError(await ask(creator, closed.id), 400, /closed/);
  await expectError(
    await ask(creator, closed.id, { date: today, startMin: 0 }),
    400,
    /already passed/,
  );
});

test("your own, hidden, paused and missing studios can't be booked", async () => {
  const studio = await addStudio(host);
  await expectError(await ask(host, studio.id), 403, /your own/);
  await host.patch(`/api/studios/${studio.id}`, { status: "paused" });
  await expectError(await ask(creator, studio.id), 409, /isn't taking/);
  await host.patch(`/api/studios/${studio.id}`, { status: "archived" });
  await expectError(await ask(creator, studio.id), 404, /doesn't exist/);
  await expectError(await ask(creator, new ObjectId().toString()), 404, /doesn't exist/);
  await expectError(await ask(creator, "not-an-id"), 404, /doesn't exist/);
});

test("only confirmed bookings block a time", async () => {
  const studio = await addStudio(host);
  const first = await request(creator, studio.id);
  await expectError(await ask(creator, studio.id), 409, /already asked/);
  const second = await request(other, studio.id, { startMin: hour(11) });

  const free = async () =>
    (await (await app.send("GET", `/api/studios/${studio.id}/availability`)).json()).booked;
  assert.deepEqual(await free(), []);
  assert.equal((await answer(host, first.id, "confirm")).status, 200);
  assert.deepEqual(await free(), [{ date: days(1), startMin: TEN, endMin: TEN + 120 }]);

  await expectError(await ask(other, studio.id), 409, /no longer available/);
  await expectError(await answer(host, second.id, "confirm"), 409, /no longer available/);
  assert.equal(await statusOf(second.id), "pending");

  // A booking may start exactly when another ends, and end when another starts.
  const next = await request(other, studio.id, { startMin: hour(12) });
  assert.equal((await answer(host, next.id, "confirm")).status, 200);

  // Cancelling opens the time again.
  assert.equal((await answer(creator, first.id, "cancel")).status, 200);
  assert.equal((await answer(host, second.id, "confirm")).status, 409);
  await request(creator, studio.id);
});

test("only the studio's host can confirm or decline", async () => {
  const studio = await addStudio(host);
  const booking = await request(creator, studio.id);
  for (const who of [creator, other]) {
    await expectError(await answer(who, booking.id, "confirm"), 404, /doesn't exist/);
    await expectError(await answer(who, booking.id, "decline"), 404, /doesn't exist/);
  }
  assert.equal(await statusOf(booking.id), "pending");

  const res = await answer(host, booking.id, "decline");
  assert.equal(res.status, 200);
  assert.equal((await res.json()).booking.status, "declined");
  await expectError(await answer(host, booking.id, "confirm"), 409, /already declined/);
  await expectError(await answer(host, booking.id, "decline"), 409, /already declined/);
  await expectError(await answer(creator, booking.id, "cancel"), 409, /can't be cancelled/);
  await expectError(await answer(host, "nonsense", "confirm"), 404, /doesn't exist/);
});

test("only its creator can cancel a booking, pending or confirmed", async () => {
  const studio = await addStudio(host);
  const pending = await request(creator, studio.id);
  await expectError(await answer(other, pending.id, "cancel"), 404, /doesn't exist/);
  await expectError(await answer(host, pending.id, "cancel"), 404, /doesn't exist/);
  assert.equal(
    (await (await answer(creator, pending.id, "cancel")).json()).booking.status,
    "cancelled",
  );
  await expectError(await answer(host, pending.id, "confirm"), 409, /was cancelled/);

  const confirmed = await request(creator, studio.id);
  await answer(host, confirmed.id, "confirm");
  await expectError(await answer(host, confirmed.id, "decline"), 409, /already confirmed/);
  assert.equal((await answer(creator, confirmed.id, "cancel")).status, 200);
  await expectError(await answer(creator, confirmed.id, "cancel"), 409, /can't be cancelled/);
});

test("bookings in the past are expired or completed, and can't be changed", async () => {
  const studio = await addStudio(host);
  const [pending, confirmed] = [
    await request(creator, studio.id),
    await request(creator, studio.id, { startMin: hour(14) }),
  ];
  await answer(host, confirmed.id, "confirm");
  await app.db
    .collection("bookings")
    .updateMany(
      { _id: { $in: [new ObjectId(pending.id), new ObjectId(confirmed.id)] } },
      { $set: { date: days(-1) } },
    );
  assert.equal(await statusOf(pending.id), "expired");
  assert.equal(await statusOf(confirmed.id), "completed");
  await expectError(await answer(host, pending.id, "confirm"), 409, /has passed/);
  await expectError(await answer(host, pending.id, "decline"), 409, /has passed/);
  await expectError(await answer(creator, confirmed.id, "cancel"), 409, /already started/);
});

test("people only see their own bookings, and the address once it is confirmed", async () => {
  const studio = await addStudio(host);
  const booking = await request(creator, studio.id);
  const mine = async (who: Person) =>
    ((await (await who.get("/api/bookings/mine")).json()).bookings as Shown[]).find(
      (b) => b.id === booking.id,
    );
  const before = await mine(creator);
  assert.ok(before && !("address" in before) && !("hostEmail" in before));
  assert.equal(await mine(other), undefined);
  assert.equal(await mine(host), undefined);
  const { bookings } = await (await other.get("/api/bookings/requests")).json();
  assert.deepEqual(bookings, []);

  await answer(host, booking.id, "confirm");
  const shown = await mine(creator);
  assert.equal(shown?.address, STUDIO.address);
  assert.equal(shown?.hostName, host.name);
  assert.equal(shown?.hostEmail, host.email);
});

test("My Listings counts the requests that wait for an answer", async () => {
  const studio = await addStudio(host);
  const first = await request(creator, studio.id);
  await request(other, studio.id);
  const waiting = async () =>
    (await (await host.get("/api/studios/mine")).json()).studios.find(
      (s: { id: string }) => s.id === studio.id,
    ).waiting;
  assert.equal(await waiting(), 2);
  await answer(host, first.id, "decline");
  assert.equal(await waiting(), 1);
});

test("two overlapping confirmations at the same moment: one works, the other gets 409", async () => {
  const studio = await addStudio(host);
  // A second login of the same host, like another open tab or phone.
  const { cookie } = await app.logIn(host.email);
  const rounds = Array.from({ length: 12 }, async (_, round) => {
    const date = days(2 + round);
    const [a, b] = await Promise.all([
      request(creator, studio.id, { date }),
      request(other, studio.id, { date, startMin: TEN + 60 }),
    ]);
    const answers = await Promise.all([
      answer(host, a.id, "confirm"),
      app.send("PATCH", `/api/bookings/${b.id}/confirm`, {}, { cookie }),
    ]);
    assert.deepEqual(answers.map((res) => res.status).sort(), [200, 409], date);
  });
  await Promise.all(rounds);

  const confirmed = await app.db
    .collection("bookings")
    .countDocuments({ studioId: new ObjectId(studio.id), status: "confirmed" });
  assert.equal(confirmed, 12);
});

test("many confirmations of one time at once still leave only one", async () => {
  const studio = await addStudio(host);
  const people = await Promise.all(
    ["Ana", "Ben", "Chi", "Dev"].map((n) => app.person(`${n} Queue`)),
  );
  const requests = await Promise.all(people.map((who) => request(who, studio.id)));
  const answers = await Promise.all(requests.map((r) => answer(host, r.id, "confirm")));
  assert.deepEqual(answers.map((res) => res.status).sort(), [200, 409, 409, 409]);
});

test("two different hosts can confirm at the same moment", async () => {
  const [a, b] = await Promise.all([addStudio(host), addStudio(other)]);
  const [first, second] = await Promise.all([request(creator, a.id), request(creator, b.id)]);
  const answers = await Promise.all([
    answer(host, first.id, "confirm"),
    answer(other, second.id, "confirm"),
  ]);
  assert.deepEqual(
    answers.map((res) => res.status),
    [200, 200],
  );
});

test("deleting a studio can't race with a new request or a confirmation", async () => {
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      const studio = await addStudio(host);
      const waiting = await request(creator, studio.id);
      const [removed, confirmed] = await Promise.all([
        host.delete(`/api/studios/${studio.id}`),
        answer(host, waiting.id, "confirm"),
        ask(other, studio.id, { startMin: hour(15) }),
      ]);
      assert.notEqual(removed.status === 200, confirmed.status === 200);
      // No open booking is left behind without a studio.
      const left = await app.db.collection("bookings").countDocuments({
        studioId: new ObjectId(studio.id),
        status: { $in: ["pending", "confirmed"] },
      });
      if (removed.status === 200) assert.equal(left, 0);
    }),
  );
});

test("the busy times of a hidden studio stay hidden", async () => {
  const studio = await addStudio(host, { status: "archived" });
  const path = `/api/studios/${studio.id}/availability`;
  assert.equal((await app.send("GET", path)).status, 404);
  assert.equal((await host.get(path)).status, 200);
});

test("one person can't send endless requests", async () => {
  const host = await app.person("Patient Host");
  const creator = await app.person("Eager Creator");
  const studio = await addStudio(host);
  const statuses = [];
  for (let i = 0; i < 31; i++) {
    const body = { studioId: studio.id, date: "2020-01-01", startMin: 600, hours: 2 };
    statuses.push((await creator.post("/api/bookings", body)).status);
  }
  assert.ok(statuses.slice(0, 30).every((status) => status === 400));
  assert.equal(statuses[30], 429);
});

test("the creator and the host can download the invoice of a confirmed booking", async () => {
  const studio = await addStudio(host, { name: "Łódź Hall ব্লক ৫", hourlyRate: 45 });
  const booking = await request(creator, studio.id, { date: days(3) });
  const path = `/api/bookings/${booking.id}/invoice`;
  await expectError(await creator.get(path), 409, /Only confirmed bookings/);

  assert.equal((await answer(host, booking.id, "confirm")).status, 200);
  for (const who of [creator, host]) {
    const res = await who.get(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.equal(
      res.headers.get("content-disposition"),
      `attachment; filename="StudioSpace-${booking.reference}.pdf"`,
    );
    // Nobody else on the way may keep a copy.
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    const pdf = Buffer.from(await res.arrayBuffer()).toString("latin1");
    assert.match(pdf, /^%PDF-/);
    assert.match(pdf, /%%EOF\s*$/);
  }
});

test("nobody else gets an invoice, and a cancelled booking has none", async () => {
  const studio = await addStudio(host);
  const booking = await request(creator, studio.id, { date: days(4) });
  const path = `/api/bookings/${booking.id}/invoice`;
  await answer(host, booking.id, "confirm");
  // The same answer as for a booking that doesn't exist.
  await expectError(await other.get(path), 404, /doesn't exist/);
  await expectError(
    await other.get(`/api/bookings/${new ObjectId()}/invoice`),
    404,
    /doesn't exist/,
  );
  await expectError(await other.get("/api/bookings/nonsense/invoice"), 404, /doesn't exist/);

  await answer(creator, booking.id, "cancel");
  await expectError(await creator.get(path), 409, /Only confirmed bookings/);
});

test("invoices keep working when the studio is gone or names use unusual letters", async () => {
  const { makeInvoice } = await import("../src/invoice.js");
  const { bookings } = await import("../src/collections.js");
  const any = await bookings.findOne({ status: "confirmed" });
  const strange = {
    ...any!,
    creatorName: "আমারা 🎉 محمد \u200d\u0301",
    studioName: "x".repeat(300),
  };
  const pdf = await makeInvoice(strange, { hostName: null, hostEmail: null, address: null });
  assert.ok(pdf.length > 5000);
  assert.equal(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length, 1);
});
