import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";

// Uses its own throwaway database, never the one in .env.
const SITE = "http://localhost:3000";
const EMAIL = "creator@example.com";
const PASSWORD = "Studio1";

let database: MongoMemoryReplSet;
let server: Server;
let base: string;
let closeClient: () => Promise<void>;

before(async () => {
  database = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  Object.assign(process.env, {
    MONGODB_URI: database.getUri("studiospace-test"),
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    BETTER_AUTH_URL: SITE,
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
  });

  // Loaded here because these files read the settings above.
  const { default: express } = await import("express");
  const { createApp } = await import("../src/app.js");
  const { client, connectDatabase } = await import("../src/db.js");
  const { handleError } = await import("../src/errors.js");
  const { requireUser } = await import("../src/require-user.js");

  await connectDatabase();
  closeClient = () => client.close();

  // A private route that makes a change, to test `requireUser` on its own.
  const app = express();
  app.post("/test/change", requireUser, (req, res) => {
    res.json({ email: req.user?.email });
  });
  app.use("/test", handleError);
  app.use(createApp());

  await new Promise<void>((ready) => {
    server = app.listen(0, "127.0.0.1", () => ready());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server?.close();
  server?.closeAllConnections();
  await closeClient?.();
  await database?.stop();
});

function post(path: string, body: unknown = {}, headers: Record<string, string> = {}) {
  return fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const signUp = (email: string, password: string) =>
  post("/api/auth/sign-up/email", { name: "Test Creator", email, password });

/** Logs in and returns the raw cookies plus a header to send them back. */
async function logIn() {
  const res = await post("/api/auth/sign-in/email", { email: EMAIL, password: PASSWORD });
  assert.equal(res.status, 200);
  const cookies = res.headers.getSetCookie();
  return { cookies, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}

test("health check reports the database", async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, database: "connected" });
});

test("private routes answer 401 when signed out", async () => {
  assert.equal((await fetch(`${base}/api/me`)).status, 401);
  assert.equal((await post("/test/change")).status, 401);
});

test("weak passwords are refused", async () => {
  for (const password of ["studio1", "STUDIO1", "Stu1"]) {
    assert.equal((await signUp("weak@example.com", password)).status, 400, password);
  }
});

test("registering works, and doesn't log the person in", async () => {
  const res = await signUp(EMAIL, PASSWORD);
  assert.equal(res.status, 200);
  assert.ok(!res.headers.getSetCookie().some((c) => c.includes("session_token=")));
});

test("passwords are never stored as typed", async () => {
  const { db } = await import("../src/db.js");
  const account = await db.collection("account").findOne({ providerId: "credential" });
  assert.ok(account?.password);
  assert.ok(!String(account.password).includes(PASSWORD));
});

test("a wrong password is refused", async () => {
  const res = await post("/api/auth/sign-in/email", { email: EMAIL, password: "Wrong99" });
  assert.equal(res.status, 401);
});

test("logging in sets HttpOnly cookies, one of them a JWT", async () => {
  const { cookies } = await logIn();
  const find = (name: string) => cookies.find((c) => c.includes(`${name}=`));
  for (const name of ["session_token", "session_data"]) {
    assert.match(find(name) ?? "", /HttpOnly/i, name);
    assert.match(find(name) ?? "", /SameSite=Lax/i, name);
  }
  const jwt = decodeURIComponent(find("session_data")!.split("=")[1]!.split(";")[0]!);
  const [header] = jwt.split(".");
  assert.equal(jwt.split(".").length, 3);
  assert.ok(JSON.parse(Buffer.from(header!, "base64url").toString()).alg);
});

test("signed-in people can use private routes", async () => {
  const { cookie } = await logIn();
  const me = await fetch(`${base}/api/me`, { headers: { cookie } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.email, EMAIL);
  assert.equal((await post("/test/change", {}, { cookie })).status, 200);
});

test("changes from another website are refused", async () => {
  const { cookie } = await logIn();
  const res = await post("/test/change", {}, { cookie, origin: "https://evil.example" });
  assert.equal(res.status, 403);
});

test("old cookies can't make changes after logging out", async () => {
  const { cookie } = await logIn();
  assert.equal((await post("/api/auth/sign-out", {}, { cookie })).status, 200);
  assert.equal((await post("/test/change", {}, { cookie })).status, 401);
});

test("unknown addresses and broken requests get clear answers", async () => {
  assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  const broken = await post("/api/nope", "{not json");
  assert.equal(broken.status, 400);
  assert.deepEqual(await broken.json(), { error: "This request couldn't be read." });
});
