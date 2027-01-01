import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { MongoMemoryReplSet } from "mongodb-memory-server";

export const SITE = "http://localhost:3000";
export const PASSWORD = "Studio1";

type Headers = Record<string, string>;
export type TestServer = Awaited<ReturnType<typeof startServer>>;
export type Person = Awaited<ReturnType<TestServer["person"]>>;

/**
 * Starts the real app on a throwaway database, never the one in .env.
 * Call it once per test file: each file runs in its own process.
 */
export async function startServer(settings: Headers = {}) {
  const database = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  Object.assign(process.env, {
    MONGODB_URI: database.getUri("studiospace-test"),
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    BETTER_AUTH_URL: SITE,
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
    TEST_LOGIN_PASSWORD: "",
    IMGBB_API_KEY: "",
    ...settings,
  });

  // Loaded here because these files read the settings above.
  const { createApp } = await import("../src/app.js");
  const { client, connectDatabase, db } = await import("../src/db.js");
  const { createIndexes } = await import("../src/collections.js");
  const { fillLists } = await import("../src/lists.js");
  await connectDatabase();
  await createIndexes();
  await fillLists();

  const server = await new Promise<Server>((ready) => {
    const listening = createApp().listen(0, "127.0.0.1", () => ready(listening));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  function send(method: string, path: string, body?: unknown, headers: Headers = {}) {
    return fetch(base + path, {
      method,
      headers: { "content-type": "application/json", origin: SITE, ...headers },
      body: body === undefined || typeof body === "string" ? body : JSON.stringify(body),
    });
  }

  const signUp = (details: Record<string, unknown>) =>
    send("POST", "/api/auth/sign-up/email", {
      name: "Test Creator",
      password: PASSWORD,
      ...details,
    });

  /** Logs in and returns the raw cookies plus a header to send them back. */
  async function logIn(email: string, password = PASSWORD) {
    const res = await send("POST", "/api/auth/sign-in/email", { email, password });
    assert.equal(res.status, 200);
    const cookies = res.headers.getSetCookie();
    return { cookies, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
  }

  /** Creates an account, logs in, and returns helpers that act as that person. */
  async function person(name: string) {
    const email = `${name.toLowerCase().replace(/\W+/g, ".")}@example.com`;
    assert.equal((await signUp({ name, email })).status, 200);
    const { cookie } = await logIn(email);
    const as =
      (method: string) =>
      (path: string, body?: unknown, headers: Headers = {}) =>
        send(method, path, body, { cookie, ...headers });
    const me = await (await as("GET")("/api/me")).json();
    return {
      id: me.user.id as string,
      name,
      email,
      cookie,
      get: as("GET"),
      post: as("POST"),
      put: as("PUT"),
      patch: as("PATCH"),
      delete: as("DELETE"),
    };
  }

  async function stop() {
    server.close();
    server.closeAllConnections();
    await client.close();
    await database.stop();
  }

  return { base, db, send, signUp, logIn, person, stop };
}
