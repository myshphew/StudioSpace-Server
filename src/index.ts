import { createApp } from "./app.js";
import { createIndexes } from "./collections.js";
import { client, connectDatabase } from "./db.js";
import { env } from "./env.js";
import { fillLists } from "./lists.js";

try {
  await connectDatabase();
  await createIndexes();
  await fillLists();
} catch (error) {
  console.error(
    "Couldn't reach the database. Is `npm run db` running, and is MONGODB_URI right?",
  );
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    console.error(`Couldn't start on port ${env.PORT}: ${error.message}`);
    process.exit(1);
  }
  console.log(`StudioSpace server ready on http://localhost:${env.PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await client.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}
