/**
 * A MongoDB for development, so nothing has to be installed on this computer.
 * Data stays in .data/ between runs. Delete that folder to start fresh.
 * It runs as a replica set because transactions need one.
 */
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const PORT = 27017;
const dbPath = fileURLToPath(new URL("../.data/db", import.meta.url));
await mkdir(dbPath, { recursive: true });

console.log("Starting the local database. The first run downloads MongoDB, so it takes longer.");

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: "rs0", count: 1, storageEngine: "wiredTiger", ip: "127.0.0.1" },
  instanceOpts: [{ port: PORT, dbPath, storageEngine: "wiredTiger" }],
});

console.log(`Local database ready on port ${PORT}. Press Ctrl+C to stop it.`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await replSet.stop({ doCleanup: false });
    process.exit(0);
  });
}
