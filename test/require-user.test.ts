import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { SITE, startServer, type Person, type TestServer } from "./helpers.js";

// A private route that makes a change, to test these checks on their own.
let app: TestServer;
let server: Server;
let address: string;
let person: Person;

before(async () => {
  app = await startServer();
  person = await app.person("Route Tester");

  const { default: express } = await import("express");
  const { handleError } = await import("../src/errors.js");
  const { requireOwnSite, requireUser } = await import("../src/require-user.js");
  const routes = express();
  routes.post("/change", requireOwnSite, requireUser, (req, res) => {
    res.json({ email: req.user?.email });
  });
  routes.use(handleError);
  await new Promise<void>((ready) => {
    server = routes.listen(0, "127.0.0.1", () => ready());
  });
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/change`;
});

after(async () => {
  server?.close();
  server?.closeAllConnections();
  await app?.stop();
});

const change = (headers: Record<string, string>) => fetch(address, { method: "POST", headers });

test("changes need a login", async () => {
  assert.equal((await change({ origin: SITE })).status, 401);
  const res = await change({ origin: SITE, cookie: person.cookie });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).email, person.email);
});

test("changes from another website are refused", async () => {
  const { cookie } = person;
  assert.equal((await change({ cookie, origin: "https://evil.example" })).status, 403);
  assert.equal((await change({ cookie })).status, 403);
});

test("old cookies can't make changes after logging out", async () => {
  const { cookie } = await app.logIn(person.email);
  const out = await app.send("POST", "/api/auth/sign-out", {}, { cookie });
  assert.equal(out.status, 200);
  assert.equal((await change({ origin: SITE, cookie })).status, 401);
});
