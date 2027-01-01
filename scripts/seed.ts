/**
 * Fills the database with sample hosts, studios and reviews, and the test login.
 * Safe to run again: it puts the sample data and the test account back as they
 * were and leaves everyone else's data alone. See scripts/seed/.
 */
import { client } from "../src/db.js";
import { env } from "../src/env.js";
import { TEST_LOGIN_EMAIL } from "../src/test-login.js";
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

const password = env.TEST_LOGIN_PASSWORD;
if (!password) {
  stop("Choose a password for the test login first: set TEST_LOGIN_PASSWORD in .env.");
}

if (mayUseOnlineDatabase && (await hasRealData())) {
  stop("This database already has studios or bookings from real people, so nothing was changed.");
}

const made = await seed(password);
console.log(`Saved ${made.studios} studios and ${made.hosts} sample hosts.`);
console.log(`Test login: ${TEST_LOGIN_EMAIL}, with TEST_LOGIN_PASSWORD from .env.`);
await client.close();
