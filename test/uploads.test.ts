import assert from "node:assert/strict";
import { after, afterEach, before, mock, test } from "node:test";
import { startServer, type Person, type TestServer } from "./helpers.js";

const KEY = "secret-imgbb-key";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

let app: TestServer;
let person: Person;
let calls: { address: string; photo: Buffer }[] = [];

before(async () => {
  app = await startServer({ IMGBB_API_KEY: KEY });
  person = await app.person("Photo Sender");
});
after(() => app.stop());
afterEach(() => {
  mock.restoreAll();
  calls = [];
});

/** Stands in for imgbb, so tests never send anything to it. */
function imgbbAnswers(status: number, body: unknown) {
  const realFetch = globalThis.fetch;
  mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.imgbb.com/")) return realFetch(input, init);
    const photo = (init?.body as FormData).get("image") as Blob;
    calls.push({ address: String(input), photo: Buffer.from(await photo.arrayBuffer()) });
    return Response.json(body, { status });
  });
}
const saved = (url: string) => ({ success: true, data: { url } });

const upload = (photo: Buffer, headers: Record<string, string> = { cookie: person.cookie }) =>
  fetch(`${app.base}/api/uploads`, {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "image/png", ...headers },
    body: new Uint8Array(photo),
  });

test("a photo goes to imgbb and its address comes back", async () => {
  imgbbAnswers(200, saved("https://i.ibb.co/abc123/room.png"));
  const res = await upload(PNG);
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { url: "https://i.ibb.co/abc123/room.png" });
  assert.equal(calls.length, 1);
  assert.ok(calls[0]!.photo.equals(PNG));
});

test("uploading needs a login from this site", async () => {
  imgbbAnswers(200, saved("https://i.ibb.co/abc123/room.png"));
  assert.equal((await upload(PNG, {})).status, 401);
  assert.equal((await upload(PNG, { cookie: person.cookie, origin: "https://evil.example" })).status, 403);
  assert.equal(calls.length, 0);
});

test("only real photos are accepted, whatever the file says it is", async () => {
  imgbbAnswers(200, saved("https://i.ibb.co/abc123/room.png"));
  for (const file of ["<svg onload=alert(1)>", "GIF89a", "RIFF1234WAVE", ""]) {
    const res = await upload(Buffer.from(file));
    assert.equal(res.status, 400, file);
    assert.match((await res.json()).error, /JPG, PNG or WebP/);
  }
  const { isPhoto } = await import("../src/uploads.js");
  assert.ok(isPhoto(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
  assert.ok(isPhoto(Buffer.from("RIFF1234WEBPVP8 ")));
  assert.equal(calls.length, 0);
});

test("a file that is too large is refused", async () => {
  imgbbAnswers(200, saved("https://i.ibb.co/abc123/room.png"));
  const res = await upload(Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]));
  assert.equal(res.status, 413);
  assert.match((await res.json()).error, /too large/);
  assert.equal(calls.length, 0);
});

test("problems at imgbb are explained without giving away the key", async () => {
  const logs: unknown[] = [];
  for (const [status, body] of [
    [400, { error: { message: "Invalid API key" } }],
    [200, saved("https://evil.example/room.png")],
    [200, "not what we expect"],
  ] as const) {
    imgbbAnswers(status, body);
    mock.method(console, "error", (...words: unknown[]) => logs.push(words));
    const res = await upload(PNG);
    assert.equal(res.status, 502);
    assert.ok(!(await res.text()).includes(KEY));
    mock.restoreAll();
  }
  assert.equal(logs.length, 3);
  assert.ok(!JSON.stringify(logs).includes(KEY));
});

test("the site can see that photo upload is on", async () => {
  assert.equal((await (await app.send("GET", "/api/settings")).json()).photoUpload, true);
});
