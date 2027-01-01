import { MongoClient } from "mongodb";
import { env } from "./env.js";

/** Give up after 5 seconds, so a wrong address fails quickly instead of hanging. */
export const client = new MongoClient(env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5_000,
});

/**
 * The database named in MONGODB_URI. Atlas addresses often name none, which the
 * driver treats as "test", so use "studiospace" then.
 */
export const db = client.db(client.options.dbName === "test" ? "studiospace" : undefined);

export async function connectDatabase() {
  await client.connect();
  await db.command({ ping: 1 });
}
