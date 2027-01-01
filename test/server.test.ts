import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PASSWORD, startServer, type TestServer } from "./helpers.js";

const EMAIL = "creator@example.com";

let app: TestServer;
before(async () => {
  app = await startServer();
});
after(() => app?.stop());

test("health check reports the database", async () => {
  const res = await app.send("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, database: "connected" });
});

test("the site can ask which optional parts are on", async () => {
  const res = await app.send("GET", "/api/settings");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { googleLogin: false, testLogin: false, photoUpload: false });
});

test("photo upload says when it is off", async () => {
  const person = await app.person("Photo Fan");
  const res = await person.post("/api/uploads", "a photo", { "content-type": "image/png" });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /photo link/);
});

test("private routes answer 401 when signed out", async () => {
  assert.equal((await app.send("GET", "/api/me")).status, 401);
});

test("weak passwords are refused, with the reason", async () => {
  const weak = { abcdef: /uppercase/, ABCDEF: /lowercase/, Abc: /6 characters/ };
  for (const [password, reason] of Object.entries(weak)) {
    const res = await app.signUp({ email: "weak@example.com", password });
    assert.equal(res.status, 400, password);
    assert.match((await res.json()).message, reason);
  }
});

test("registering works, and doesn't log the person in", async () => {
  const res = await app.signUp({ email: EMAIL });
  assert.equal(res.status, 200);
  assert.ok(!res.headers.getSetCookie().some((c) => c.includes("session_token=")));
});

test("registering a used email doesn't say that it's taken", async () => {
  assert.equal((await app.signUp({ email: EMAIL })).status, 200);
  assert.equal(await app.db.collection("user").countDocuments({ email: EMAIL }), 1);
});

test("profile photos may only come from approved websites", async () => {
  const good = "https://i.ibb.co/abc123/me.jpg";
  for (const image of [
    "https://evil.example/me.jpg",
    "http://i.ibb.co/abc123/me.jpg",
    "https://i.ibb.co.evil.example/me.jpg",
    "https://i.ibb.co@evil.example/me.jpg",
    "javascript:alert(1)",
  ]) {
    assert.equal((await app.signUp({ email: "photo@example.com", image })).status, 400, image);
  }
  assert.equal((await app.signUp({ email: "photo@example.com", image: good })).status, 200);
  const saved = await app.db.collection("user").findOne({ email: "photo@example.com" });
  assert.equal(saved?.image, good);
});

test("passwords are never stored as typed", async () => {
  const account = await app.db.collection("account").findOne({ providerId: "credential" });
  assert.ok(account?.password);
  assert.ok(!String(account.password).includes(PASSWORD));
});

test("a wrong password is refused", async () => {
  const res = await app.send("POST", "/api/auth/sign-in/email", {
    email: EMAIL,
    password: "Wrong99",
  });
  assert.equal(res.status, 401);
});

test("logging in sets HttpOnly cookies, one of them a JWT", async () => {
  const { cookies } = await app.logIn(EMAIL);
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
  const { cookie } = await app.logIn(EMAIL);
  const me = await app.send("GET", "/api/me", undefined, { cookie });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.email, EMAIL);
});

test("people can change their own profile, within the rules", async () => {
  const user = await app.person("Profile Person");
  const save = (body: unknown) => user.post("/api/auth/update-user", body);

  assert.equal((await save({ name: "  New Name  ", bio: "I film.", location: "Dhaka" })).status, 200);
  const saved = await app.db.collection("user").findOne({ email: user.email });
  assert.equal(saved?.name, "New Name");
  assert.equal(saved?.bio, "I film.");
  assert.equal(saved?.location, "Dhaka");

  assert.equal((await save({ name: "N" })).status, 400);
  assert.equal((await save({ bio: "x".repeat(501) })).status, 400);
  assert.equal((await save({ bio: { $ne: null } })).status, 400);
  assert.equal((await save({ image: "https://evil.example/me.jpg" })).status, 400);
  assert.equal((await save({ email: "other@example.com" })).status, 400);
  const signedOut = await app.send("POST", "/api/auth/update-user", { name: "Nobody" });
  assert.equal(signedOut.status, 401);
});

test("unknown addresses and broken requests get clear answers", async () => {
  assert.equal((await app.send("GET", "/api/nope")).status, 404);
  const broken = await app.send("POST", "/api/nope", "{not json");
  assert.equal(broken.status, 400);
  assert.deepEqual(await broken.json(), { error: "This request couldn't be read." });
});
