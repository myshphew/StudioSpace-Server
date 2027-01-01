import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startServer, type Person, type TestServer } from "./helpers.js";
import { addStudio } from "./studio-samples.js";

let app: TestServer;
let host: Person;
let creator: Person;

before(async () => {
  app = await startServer();
  host = await app.person("Hana Rahman");
  creator = await app.person("Cara Islam");
});
after(() => app.stop());

const names = async (person: Person) =>
  (await (await person.get("/api/favorites")).json()).studios.map((s: { name: string }) => s.name);

test("signed-out people have no saved studios", async () => {
  const studio = await addStudio(host);
  assert.equal((await app.send("GET", "/api/favorites")).status, 401);
  assert.equal((await app.send("PUT", `/api/favorites/${studio.id}`)).status, 401);
  assert.equal((await app.send("DELETE", `/api/favorites/${studio.id}`)).status, 401);
});

test("saved studios come newest first, only for the person who saved them", async () => {
  const first = await addStudio(host, { name: "First Room" });
  const second = await addStudio(host, { name: "Second Room" });
  assert.equal((await creator.put(`/api/favorites/${first.id}`)).status, 200);
  assert.equal((await creator.put(`/api/favorites/${second.id}`)).status, 200);
  assert.deepEqual(await names(creator), ["Second Room", "First Room"]);
  assert.deepEqual(await names(host), []);

  const [card] = (await (await creator.get("/api/favorites")).json()).studios;
  assert.equal(card.availability, "available");
  assert.equal(card.address, undefined, "the exact address stays private");

  assert.equal((await creator.delete(`/api/favorites/${second.id}`)).status, 200);
  assert.equal((await creator.delete(`/api/favorites/${second.id}`)).status, 200);
  assert.deepEqual(await names(creator), ["First Room"]);
});

test("saving the same studio many times at once keeps one record", async () => {
  const studio = await addStudio(host, { name: "Popular Room" });
  const answers = await Promise.all(
    Array.from({ length: 8 }, () => creator.put(`/api/favorites/${studio.id}`)),
  );
  assert.deepEqual(answers.map((res) => res.status), Array(8).fill(200));
  assert.equal((await names(creator)).filter((name: string) => name === "Popular Room").length, 1);
});

test("studios that don't exist or aren't public can't be saved", async () => {
  const draft = await addStudio(host, { name: "Secret Draft", status: "draft" });
  assert.equal((await creator.put(`/api/favorites/${draft.id}`)).status, 404);
  assert.equal((await creator.put("/api/favorites/ffffffffffffffffffffffff")).status, 404);
  assert.equal((await creator.put("/api/favorites/not-an-id")).status, 404);
});

test("archived studios are hidden, and deleted ones are forgotten", async () => {
  const studio = await addStudio(host, { name: "Moving Room" });
  await creator.put(`/api/favorites/${studio.id}`);
  await host.patch(`/api/studios/${studio.id}`, { status: "archived" });
  assert.ok(!(await names(creator)).includes("Moving Room"));
  await host.patch(`/api/studios/${studio.id}`, { status: "active" });
  assert.ok((await names(creator)).includes("Moving Room"));

  assert.equal((await host.delete(`/api/studios/${studio.id}`)).status, 200);
  assert.ok(!(await names(creator)).includes("Moving Room"));
  const { ObjectId } = await import("mongodb");
  const left = await app.db.collection("favorites").countDocuments({ studioId: new ObjectId(studio.id) });
  assert.equal(left, 0);
});
