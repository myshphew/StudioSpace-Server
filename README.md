# StudioSpace server

The server for StudioSpace: accounts and studios today, bookings next. It uses Express, MongoDB, Better Auth and TypeScript.

The website is a separate project, in the `client` folder next to this one. Its `product.md` and `security.md` describe what this server must do.

## Run it on your computer

You need Node.js 22.24 or newer.

```bash
npm install
cp .env.example .env
```

Put a secret in `.env` as `BETTER_AUTH_SECRET`. This makes one:

```bash
openssl rand -base64 32
```

Then use three terminal windows:

| Window | Folder | Command | What it runs |
| --- | --- | --- | --- |
| 1 | `server` | `npm run db` | A local database. Data is kept in `.data/` |
| 2 | `server` | `npm run dev` | This server, on port 4000 |
| 3 | `client` | `npm run dev` | The website, on http://localhost:3000 |

To check the connection, open http://localhost:3000/api/health. It should say `"database":"connected"`.

The first `npm run db` downloads MongoDB, so it takes longer.

**Add sample data:** choose a password for the test account, put it in `.env` as `TEST_LOGIN_PASSWORD`, then run `npm run seed`. It adds 12 sample hosts, 14 studios with reviews, and the test login `demo@studiospace.app`. Running it again puts the sample data and the test account back as they were. It leaves everyone else's data alone.

The seed refuses to run on the live site. It also refuses an online database, unless you say it is a new one with `npm run seed -- --new-online-database` and nobody has added studios or bookings there yet.

## Commands

| Command | What it does |
| --- | --- |
| `npm run db` | Starts the local database |
| `npm run dev` | Starts the server and restarts it when you save a file |
| `npm run seed` | Adds the sample data and the test login. Safe to run again |
| `npm test` | Tests logins, permissions and studios, using a separate throwaway database |
| `npm run typecheck` | Looks for type errors |
| `npm run build`, then `npm start` | Builds and runs the live version |

## Settings

[.env.example](.env.example) lists and explains every setting. The server won't start if one is missing or wrong, and it tells you which.

**Use MongoDB Atlas:** paste its connection string into `MONGODB_URI`. You no longer need `npm run db`.

**Turn on Google login:** create a login client in the Google Cloud console, add `http://localhost:3000/api/auth/callback/google` as a redirect address, and fill in both `GOOGLE_` settings. The live site needs its own redirect address too.

**Turn on photo upload:** get a free key at [api.imgbb.com](https://api.imgbb.com) and fill in `IMGBB_API_KEY`. Without it, the site says upload is off and people can still add photos by link.

## What works now

| Address | Who | What it does |
| --- | --- | --- |
| `GET /api/health` | Everyone | Says whether the database is reachable |
| `GET /api/settings` | Everyone | Says which optional parts are on, such as Google login and photo upload |
| `/api/auth/*` | Everyone | Register, log in, log out, edit your profile. Run by Better Auth |
| `GET /api/me` | Signed in | Returns the signed-in user. An example of a private route |
| `POST /api/test-login` | Everyone | Logs in to the test account. Off when `TEST_LOGIN_PASSWORD` is empty |
| `GET /api/studios` | Everyone | Active studios. Accepts `search`, `location`, `category`, `maxPrice`, `minCapacity`, `minRating`, `amenities`, `date`, `sort`, `limit` and `page` |
| `GET /api/studios/:id` | Everyone | One studio with its host and reviews. Drafts and archived studios are only for their owner |
| `GET /api/studios/mine` | Signed in | Your own studios |
| `POST /api/studios` | Signed in | Adds a studio |
| `PATCH`, `DELETE /api/studios/:id` | Owner | Changes or deletes it. Deleting is blocked while there are upcoming confirmed bookings |
| `POST /api/uploads` | Signed in | Saves a photo at imgbb. Send the JPG, PNG or WebP itself, up to 4 MB |
| `GET /api/studios/:id/availability` | Everyone | The times that are already booked, without saying by whom |
| `POST /api/bookings` | Signed in | Asks for a time. The server checks the rules and works out the price |
| `GET /api/bookings/mine` | Signed in | Your bookings |
| `GET /api/bookings/requests` | Signed in | Bookings of your studios |
| `PATCH /api/bookings/:id/confirm` or `/decline` | Host | Answers a request |
| `PATCH /api/bookings/:id/cancel` | Creator | Cancels a booking that hasn't started |
| `GET /api/favorites` | Signed in | Your saved studios |
| `PUT` or `DELETE /api/favorites/:id` | Signed in | Saves a studio, or removes it from your list |

Favourites aren't built yet.

**How double bookings are stopped.** Every change to a studio's bookings first updates the studio's own record, all inside one database transaction. MongoDB runs such changes in turn, so two people can't both pass the same check. The tests confirm overlapping requests at the same moment to prove it.

## Where things are

| File | Job |
| --- | --- |
| `src/index.ts` | Connects to the database and starts the server |
| `src/app.ts` | The list of routes. Add new ones here |
| `src/auth.ts` | Login and cookies |
| `src/account-rules.ts` | The rules for passwords, names, bios and profile photos |
| `src/images.ts` | The websites photos may come from |
| `src/uploads.ts` | Photo upload |
| `src/studios.ts` | The studio routes |
| `src/studio-rules.ts` | What a studio may contain, and the search options |
| `src/bookings.ts` | The booking routes and the double-booking check |
| `src/booking-rules.ts` | What a request may contain, and when a booking counts as expired or completed |
| `src/schedule.ts` | Opening hours and free times, in Dhaka time |
| `src/collections.ts` | What is saved in each collection, and its indexes |
| `src/validate.ts` | Checks what people send |
| `src/require-user.ts` | Put it before a private route. Answers `401` when nobody is signed in |
| `src/errors.ts` | Turns errors into clear answers |
| `src/db.ts` | The database connection |
| `src/env.ts` | Checks the settings |
| `server.js` | Starts the built server on Vercel. Not used anywhere else |

## Before going live

Better Auth limits repeated login attempts by visitor address. Behind Vercel and a server host, set its `ipAddress` options first, or all visitors may be counted as one. See "Limits and headers" in the client's `security.md`.
