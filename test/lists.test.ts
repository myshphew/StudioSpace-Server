import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Document } from "mongodb";
import { startServer, type Person, type TestServer } from "./helpers.js";
import { addStudio, STUDIO } from "./studio-samples.js";

let server: TestServer;
let host: Person;
let fillLists: typeof import("../src/lists.js").fillLists;

before(async () => {
  server = await startServer();
  ({ fillLists } = await import("../src/lists.js"));
  host = await server.person("Lena Lists");
});
after(() => server.stop());

const lists = async () => (await server.send("GET", "/api/lists")).json();
const inDatabase = (name: string) => server.db.collection<Document & { _id: string }>(name);

test("everyone can read the lists, in order", async () => {
  const { categories, amenities, tags } = await lists();
  assert.deepEqual(
    categories.map((c: { id: string }) => c.id),
    ["photography", "film", "podcast", "music", "art"],
  );
  assert.equal(categories[2].label, "Podcast Room");
  assert.equal(categories[2].equipment[0], "Broadcast microphones");
  assert.match(categories[2].image, /^https:\/\/images\.unsplash\.com\//);
  assert.equal(amenities[0], "Wi-Fi");
  assert.deepEqual(tags, []);
});

test("tags are what active studios offer, the most common first", async () => {
  await addStudio(host, { amenities: ["Wi-Fi", "Parking"], equipment: ["Green screen"] });
  await addStudio(host, { amenities: ["Parking"], equipment: ["My own words"] });
  await addStudio(host, { amenities: ["Kitchenette"], status: "draft" });
  assert.deepEqual((await lists()).tags, ["Parking", "Green screen", "Wi-Fi"]);
});

test("changes in the database show, and starting again keeps them", async () => {
  await inDatabase("categories").insertOne({ _id: "dance", label: "Dance Room", position: 9 });
  await inDatabase("categories").updateOne(
    { _id: "film" },
    { $set: { label: "Film Stage", image: "https://evil.example/a.jpg" } },
  );
  await inDatabase("amenities").deleteOne({ _id: "Parking" });
  await fillLists();

  const { categories, amenities } = await lists();
  assert.equal(categories[1].label, "Film Stage");
  assert.equal(categories[1].image, null);
  assert.deepEqual(categories[5], {
    id: "dance",
    label: "Dance Room",
    blurb: "",
    image: null,
    imageAlt: "",
    equipment: [],
    samplePhotos: [],
  });
  assert.ok(!amenities.includes("Parking"));
});

test("a studio's category must be in the database", async () => {
  const dance = await host.post("/api/studios", { ...STUDIO, category: "dance" });
  assert.equal(dance.status, 201);
  const { studio } = await dance.json();

  const made = await host.post("/api/studios", { ...STUDIO, category: "garage" });
  assert.equal(made.status, 400);
  assert.deepEqual(Object.keys((await made.json()).fields), ["category"]);
  const changed = await host.patch(`/api/studios/${studio.id}`, { category: "garage" });
  assert.equal(changed.status, 400);

  // Other changes still work once the category is gone from the list.
  await inDatabase("categories").deleteOne({ _id: "dance" });
  assert.equal((await host.patch(`/api/studios/${studio.id}`, { hourlyRate: 44 })).status, 200);
});
