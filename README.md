# StudioSpace server

The server for StudioSpace: accounts, studios, photos, bookings, saved studios and messages. It uses Express, MongoDB, Better Auth and TypeScript.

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
| `npm test` | Tests every route, using a separate throwaway database |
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
| `GET /api/bookings/:id/invoice` | Creator or host | The PDF invoice of a confirmed booking |
| `GET /api/favorites` | Signed in | Your saved studios |
| `PUT` or `DELETE /api/favorites/:id` | Signed in | Saves a studio, or removes it from your list |
| `POST /api/contact` | Everyone | Saves a message from the contact form |
| `POST /api/newsletter` | Everyone | Saves an email address for the newsletter |
| `GET /api/my-address` | Everyone | Shows visitors their own address. Used to check `TRUST_PROXY` |

Messages and newsletter addresses are saved in the `messages` and `subscribers` collections. Read them in MongoDB Atlas or Compass; there is no page for it.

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
| `src/invoice.ts` | The PDF invoice. Its fonts are in `fonts` |
| `src/favorites.ts` | Saved studios |
| `src/messages.ts` | The contact and newsletter forms |
| `src/limits.ts` | Request limits |
| `src/schedule.ts` | Opening hours and free times, in Dhaka time |
| `src/collections.ts` | What is saved in each collection, and its indexes |
| `src/validate.ts` | Checks what people send |
| `src/require-user.ts` | Put it before a private route. Answers `401` when nobody is signed in |
| `src/errors.ts` | Turns errors into clear answers |
| `src/db.ts` | The database connection |
| `src/env.ts` | Checks the settings |
| `server.js` | Starts the built server on Vercel. Not used anywhere else |

## Request limits

Counted in the database, so they also hold when the host runs several copies of the server. Too many requests answer `429` with the time to wait.

| What | Limit |
| --- | --- |
| Login | 3 in 10 seconds per visitor, and 20 in 15 minutes per account |
| Register | 10 in 10 minutes per visitor |
| Test login | 30 an hour per visitor |
| Booking requests | 30 an hour per person |
| New studios, photo uploads, invoices | 60 an hour each, per person |
| Contact form | 5 an hour per visitor |
| Newsletter | 10 an hour per visitor |
| Contact and newsletter together from everyone | 500 a day each |

The per-visitor limits for login and register only run on the live site, where `NODE_ENV` is `production`.

**Set `TRUST_PROXY` on the live site.** A request passes through the website's host and the server's host first. Without the right number, all visitors count as one person. Start with `1` and open `/api/my-address` on the live website. It should show the same address as a "what is my IP" page. If it doesn't, add one and try again. Use the lowest number that works, because a higher one lets people fake their address.
