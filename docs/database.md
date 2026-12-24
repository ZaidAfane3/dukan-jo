# Database and accounts

Merchants' accounts and their stores are kept in PostgreSQL. A merchant can sign up, set up the store and pick a theme,
close the site, and come back days later (in the same browser or on another device) to carry on where they stopped.

## How it runs

`docker-compose.yml` starts two containers:

| Container | What it is |
| --- | --- |
| `dukkan-jo` | The Next.js app. It reaches the database through `DATABASE_URL`. |
| `dukkan-db` | PostgreSQL 16. No port is opened to the outside, so only the app can reach it. |

The data lives in the Docker volume `dukkan-db`. Rebuilds, `docker compose up -d`, restarts and the auto-deploy
(`deploy/deploy.sh`) all keep it. **`docker compose down -v` or `docker volume rm` deletes every account, so don't use them.**

The tables are created by the app on its first request (`server/db.ts`), so there is no migration step. With
`DATABASE_MUST_HAVE_DATA=on` it refuses an empty database instead; that and putting back an older copy are in
[restore.md](restore.md).

## The database password

Put a `.env` file next to `docker-compose.yml` on the server (it is git-ignored):

```
POSTGRES_PASSWORD=a-long-random-password
```

Without it, a built-in default is used. That only works because the database is not reachable from outside the
server, so set a real password.

Postgres takes the password only the first time it starts with an empty volume. If the database is already running
with the default password, change it on the server like this:

```bash
docker exec -it dukkan-db psql -U dukkan -d dukkan -c "ALTER USER dukkan PASSWORD 'the-new-password';"
# put the same password in .env, then:
docker compose up -d
```

## Tables

| Table | What it holds |
| --- | --- |
| `accounts` | Email (unique), name, mobile (unique, `+9627XXXXXXXX`), the password hash (scrypt, salted), created date; and how far the welcome guide got and that it ended (`guide_step`, `guide_end`, `guide_ended_at`), so it opens by itself once. |
| `sessions` | Sign-ins. The browser holds a random token in an http-only cookie (`bastah-session`); the table keeps only its SHA-256. Lasts 60 days and is renewed while it is used. |
| `store_data` | Everything a store saves, one row per key (`seen-setup`, `seen-themes`, the store design, products, orders...). |

Every other table (stores, the orders customers place, returns, pictures, tickets, Diwan...) is in `server/schema.ts` and
`server/shopperSchema.ts`, each with a note that says what it is for.

## How a store is saved

The server's copy is the store. A page asks for the values it shows (`components/store/memory.ts`,
`GET /api/store/kinds?of=`) and keeps them in memory only. A change says what the merchant did, not the whole value:
`POST /api/store/change/<kind>/<id>` does it on the store's own copy, all or none, in one transaction
(`server/store/change.ts`), and answers with the values as they are now. The page says "saved" after that answer. A
guest's store and the tour are kept in the browser (`components/pageStorage.ts`), changed by the same rules
(`components/store/backend.ts`).

## API

| Route | Does |
| --- | --- |
| `POST /api/auth/signup` | `{ name, email, phone, password }` → `ok`, `taken`, `taken-phone`, `invalid` |
| `POST /api/auth/login` | `{ id, password }` (email or mobile) → `ok`, `none`, `wrong` |
| `POST /api/auth/logout` | Ends the session |
| `GET /api/auth/me` | The signed-in account, or 401 |
| `GET /api/store/kinds?of=<kind>,<kind>` | These values of the account's store, with their versions |
| `POST /api/store/change/<kind>/<id>` | `{ do: [change, ...] }` → `ok` with the values now, or why not (`changed`, `invalid`, `plan`...) |

Requests that change something must come from the site itself (checked against the `Origin` header). Sign-up and
log-in are rate-limited per visitor. Store data is capped at 3 MB per key and 20 MB per account.
