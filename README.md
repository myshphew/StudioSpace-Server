# StudioSpace server

The server for StudioSpace: accounts, studios, photos, bookings, saved studios and messages. It uses Express, MongoDB, Better Auth and TypeScript.

- **Live server:** https://studiospace-server-myshphew.vercel.app. To check it, open [/api/health](https://studiospace-server-myshphew.vercel.app/api/health)
- **Live site:** https://studiospace-myshphew.vercel.app
- **Website:** [StudioSpace-Client](https://github.com/myshphew/StudioSpace-Client), a separate project. Its `product.md` and `security.md` describe what this server must do

## Features

- Login with email or Google, kept in cookies that scripts can't read, with a JWT
- Studios with search, filters and sorting. Only owners can change them
- Bookings that the host confirms, where two people can never get the same time
- Saved studios, photo upload, PDF invoices, and the contact and newsletter forms
- Checks on everything people send, and request limits

**Built with** Express 5, MongoDB, Better Auth, Zod, Helmet, PDFKit and TypeScript.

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

The seed refuses to run on the live site. It also refuses an online database, unless you say it is a new one and nobody has added studios or bookings there yet. See [Put it online](#put-it-online).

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

**Use MongoDB Atlas:** paste its connection string into `MONGODB_URI`. You no longer need `npm run db`. Keep the live site's database apart from the one you try things out on.

**Turn on Google login:** create a login client in the Google Cloud console, add `http://localhost:3000/api/auth/callback/google` as a redirect address, and fill in both `GOOGLE_` settings. The live site needs its own redirect address too.

**Turn on photo upload:** get a free key at [api.imgbb.com](https://api.imgbb.com) and fill in `IMGBB_API_KEY`. Without it, the site says upload is off and people can still add photos by link.

## Routes

| Address | Who | What it does |
| --- | --- | --- |
| `GET /api/health` | Everyone | Says whether the database is reachable |
| `GET /api/settings` | Everyone | Says which optional parts are on, such as Google login and photo upload |
| `/api/auth/*` | Everyone | Register, log in, log out, edit your profile. Run by Better Auth |
| `GET /api/me` | Signed in | Returns the signed-in user. An example of a private route |
| `POST /api/test-login` | Everyone | Logs in to the test account. Off when `TEST_LOGIN_PASSWORD` is empty |
| `GET /api/lists` | Everyone | The categories, amenities and search tags, from the database |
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

**Categories and amenities are in the database too.** The server adds a starting set when it first runs on an empty database, and never touches them again. To change them, edit these collections in MongoDB Atlas or Compass. The site follows after a reload.

| Collection | One document is |
| --- | --- |
| `categories` | `_id` is the short name for web addresses, with small letters, numbers and dashes only, such as `podcast`. It can't be changed later. Then `label`, `blurb`, `image`, `imageAlt`, `equipment` (suggestions for hosts), `samplePhotos` and `position` (its place in the list) |
| `amenities` | `_id` is the name people see, and `position` its place in the list |

Photos must come from the websites in `src/images.ts`. Before removing a category, move its studios to another one.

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
| `src/lists.ts` | Categories, amenities and search tags |
| `src/starting-lists.ts` | What those lists start with in a new database |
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

## Put it online

The site and the server need each other's address, so follow this order.

**1. Database, on [MongoDB Atlas](https://www.mongodb.com/atlas)**

1. Make a free cluster and a database user with a long password. Give it access to one database only.
2. Under Network Access, allow your server's addresses. Render lists them on the service's page. Vercel has no fixed ones, so it needs `0.0.0.0/0`, which makes the long password matter even more.
3. Copy the connection string and put the database name after the address: `mongodb+srv://…mongodb.net/studiospace`.

**2. This server, on [Render](https://render.com)**

1. Make a new Web Service from this repository.
2. Build command: `npm ci --include=dev && npm run build`. Start command: `npm start`. Health check path: `/api/health`.
3. Add the settings below, and deploy.

| Setting | Live value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | The connection string from step 1 |
| `BETTER_AUTH_SECRET` | A new one, not the one from your computer |
| `BETTER_AUTH_URL` | The **website's** address. Until you know it, use `https://example.com` and change it in step 4 |
| `TRUST_PROXY` | `1` to start with. See step 5 |
| `TEST_LOGIN_PASSWORD` | The test account's password. Use it nowhere else |
| `IMGBB_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. Without them, those parts are off and the site says so |
| `MONGOMS_DISABLE_POSTINSTALL` | `1`, so the build skips the test database |

On Render's free plan, the server goes to sleep when nobody visits, and the next visitor waits up to a minute. Vercel works too: import this repository and add the same settings. `server.js` is there for that.

**3. The website, on [Vercel](https://vercel.com)**

Import the website's repository. Set `API_ORIGIN` to the server's address and `NEXT_PUBLIC_SITE_URL` to the website's own, both without a slash at the end. Deploy.

**4. Connect them**

1. Change `BETTER_AUTH_URL` on the server to the website's address, and deploy the server again.
2. For Google login, add `https://<your-site>/api/auth/callback/google` as a redirect address in the Google Cloud console.
3. Open `https://<your-site>/api/health`. It should say `"database":"connected"`.

**5. Set `TRUST_PROXY`**

A request passes through the website's host and the server's host first. Without the right number, all visitors count as one person, and the request limits lock everyone out together. Open `/api/my-address` on the live website. It should show the same address as a "what is my IP" page. If it doesn't, add one and try again.

Use the lowest number that works, because a higher one lets people fake their address. This must **not** show `1.2.3.4`:

```bash
curl -H "X-Forwarded-For: 1.2.3.4" https://<your-site>/api/my-address
```

Someone who skips the website and calls the server's own address may still fake theirs. The limits per account and per day don't depend on it.

**6. Add the sample data, once**

On your computer, put the live connection string and the live test password in a copy of `.env`, for example `.env.live`. Git ignores it. Then run:

```bash
npx tsx --env-file=.env.live scripts/seed.ts --new-online-database
```

It stops if people have already added studios or bookings. `BETTER_AUTH_URL` in that file must stay `http://localhost:3000`, because the seed refuses to run for a live site.
