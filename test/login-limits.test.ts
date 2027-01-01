import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PASSWORD, startServer, type TestServer } from "./helpers.js";

// Better Auth only counts logins on the live site, so this file runs as one.
let app: TestServer;
before(async () => {
  app = await startServer({
    NODE_ENV: "production",
    TRUST_PROXY: "1",
    TEST_LOGIN_PASSWORD: PASSWORD,
  });
});
after(() => app.stop());

const logIn = (email: string, address: string) =>
  app.send(
    "POST",
    "/api/auth/sign-in/email",
    { email, password: "Wrong1" },
    { "x-forwarded-for": address },
  );

test("guessing quickly from one address is stopped, others can still log in", async () => {
  const statuses = [];
  for (let i = 0; i < 5; i++) {
    statuses.push((await logIn(`person${i}@example.com`, "192.0.2.1")).status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
  assert.equal((await logIn("person@example.com", "192.0.2.2")).status, 401);

  // Sending the header we use ourselves doesn't make someone a new visitor.
  const trick = await app.send(
    "POST",
    "/api/auth/sign-in/email",
    { email: "person@example.com", password: "Wrong1" },
    { "x-forwarded-for": "192.0.2.1", "x-client-address": "198.51.100.1" },
  );
  assert.equal(trick.status, 429);
});

test("one account can't be guessed at from many addresses", async () => {
  const email = "demo@studiospace.app";
  await app.signUp({ name: "Test Account", email });
  const statuses = [];
  for (let i = 1; i <= 21; i++) statuses.push((await logIn(email, `198.51.100.${i}`)).status);
  assert.deepEqual(new Set(statuses.slice(0, 20)), new Set([401]));
  assert.equal(statuses[20], 429);
  const refused = await logIn(email.toUpperCase(), "198.51.100.99");
  assert.match((await refused.json()).message, /^Too many tries\. Please try again in 15 minutes\.$/);

  // So nobody can lock the public test account's own button.
  assert.equal((await app.send("POST", "/api/test-login")).status, 200);
});
