/**
 * Fills the database with sample hosts, studios, reviews and bookings.
 * Safe to run again: it puts the sample data back as it was and leaves everyone
 * else's data alone. See scripts/seed/.
 */
import { client } from "../src/db.js";
import { env } from "../src/env.js";
import { hasRealData, refusal, seed } from "./seed/seed.js";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const { srvHost, hosts } = client.options;
const mayUseOnlineDatabase = process.argv.includes("--new-online-database");
const reason = refusal({
  siteUrl: env.BETTER_AUTH_URL,
  isHosted:
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.RENDER ?? process.env.VERCEL),
  databaseHosts: srvHost ? [srvHost] : hosts.map((address) => address.host ?? ""),
  mayUseOnlineDatabase,
});
if (reason) stop(reason);

if (mayUseOnlineDatabase && (await hasRealData())) {
  stop("This database already has studios or bookings from real people, so nothing was changed.");
}

const made = await seed();
console.log(`Saved ${made.studios} studios and ${made.hosts} sample hosts.`);
console.log("Nobody can log in as a sample host. Register on the site to try booking.");
await client.close();
