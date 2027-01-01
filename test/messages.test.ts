import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startServer, type TestServer } from "./helpers.js";

let app: TestServer;
before(async () => {
  // One service in front, as on a live site, so each test can have its own visitors.
  app = await startServer({ TRUST_PROXY: "1" });
});
after(() => app.stop());

const from = (address: string) => ({ "x-forwarded-for": address });
const MESSAGE = {
  name: "Cara Islam",
  email: "Cara@Example.com",
  subject: "hosting",
  message: "How do I list a room I share with a friend?",
};

test("the newsletter form saves each address once", async () => {
  for (const email of ["Reader@Example.com", " reader@example.com "]) {
    const res = await app.send("POST", "/api/newsletter", { email }, from("192.0.2.1"));
    assert.equal(res.status, 201, "the same answer both times");
  }
  const saved = await app.db.collection("subscribers").find().toArray();
  assert.deepEqual(saved.map((s) => s.email), ["reader@example.com"]);
});

test("the contact form saves the message", async () => {
  const res = await app.send("POST", "/api/contact", MESSAGE, from("192.0.2.2"));
  assert.equal(res.status, 201);
  const saved = await app.db.collection("messages").findOne({ name: "Cara Islam" });
  assert.equal(saved?.email, "cara@example.com");
  assert.equal(saved?.message, MESSAGE.message);
});

test("bad data is refused with the problem for each field", async () => {
  const bad: [string, unknown, string][] = [
    ["/api/newsletter", {}, "email"],
    ["/api/newsletter", { email: "not an email" }, "email"],
    ["/api/newsletter", { email: { $ne: null } }, "email"],
    ["/api/newsletter", { email: "a@example.com", admin: true }, "admin"],
    ["/api/contact", { ...MESSAGE, message: "Hi" }, "message"],
    ["/api/contact", { ...MESSAGE, subject: "spam" }, "subject"],
    ["/api/contact", { ...MESSAGE, name: "" }, "name"],
  ];
  for (const [path, body, field] of bad) {
    const res = await app.send("POST", path, body, from("192.0.2.3"));
    assert.equal(res.status, 400, `${path} ${JSON.stringify(body)}`);
    assert.ok((await res.json()).fields[field]);
  }
  const other = await app.send("POST", "/api/contact", MESSAGE, { origin: "https://evil.example" });
  assert.equal(other.status, 403);
});

test("too many messages from one address answer 429, others can still write", async () => {
  // At the same moment, so the count can't be tricked by speed.
  const answers = await Promise.all(
    Array.from({ length: 9 }, () => app.send("POST", "/api/contact", MESSAGE, from("192.0.2.4"))),
  );
  const statuses = answers.map((res) => res.status).sort();
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429, 429, 429, 429]);
  const refused = answers.find((res) => res.status === 429)!;
  assert.match((await refused.json()).error, /try again in 1 hour\.$/);
  assert.equal((await app.send("POST", "/api/contact", MESSAGE, from("192.0.2.5"))).status, 201);

  // What the visitor puts in front of the real address doesn't help.
  const trick = await app.send("POST", "/api/contact", MESSAGE, from("203.0.113.9, 192.0.2.4"));
  assert.equal(trick.status, 429);
});

test("a limit ends when its time is over", async () => {
  const { countUse, waitingTime } = await import("../src/limits.js");
  assert.equal(await countUse("test", 1, 10), 0);
  const wait = await countUse("test", 1, 10);
  assert.ok(wait > 590 && wait <= 600);
  assert.equal(waitingTime(wait), "10 minutes");
  const { limits } = await import("../src/collections.js");
  await limits.updateOne({ _id: "test" }, { $set: { expiresAt: new Date() } });
  assert.equal(await countUse("test", 1, 10), 0);
});

test("the site can tell which address it sees", async () => {
  const res = await app.send("GET", "/api/my-address", undefined, from("198.51.100.7"));
  assert.deepEqual(await res.json(), { address: "198.51.100.7" });
});
