# Putting back an older copy of the database

For when the database is lost or broken and a copy of it has to take its place. It starts from a copy made with
`pg_dump -Fc` (called `copy.dump` below). Everything is typed on the server, in the folder with `docker-compose.yml`.

Two things to know first:

- Whatever happened after the copy was made is gone: orders, changes, new accounts, and also the safety actions (a
  staff member switched off, a store suspended, a picture taken down, a password changed, an unsubscribe).
- The copy opens only with the same `DUKKAN_DATA_KEY` it was saved with. Never make a new key.

## Steps

1. **Turn the automatic deploy off.** It starts the app by itself, which must not happen before step 8. On GitHub:
   Actions, "Build and push Docker image", the three dots, "Disable workflow". Then look at the runs there: when one is
   still going, wait until it ends. Nobody runs `deploy/deploy.sh` by hand either.

2. **Stop the app**, and leave the database running. Nobody can use Bastah until step 8.

   ```bash
   docker compose stop app
   docker compose up -d --no-deps db
   ```

3. **Put the copy into a new database beside the old one.** Stop here if it reports an error: nothing was replaced yet.

   ```bash
   docker compose exec -T db createdb -U dukkan dukkan_restored
   docker compose exec -T db pg_restore -U dukkan -d dukkan_restored --no-owner --exit-on-error < copy.dump
   ```

4. **Swap them.** The old one is kept as `dukkan_old`, so what is in it can still be looked at.

   ```bash
   docker compose exec -T db psql -U dukkan -d postgres -c 'ALTER DATABASE dukkan RENAME TO dukkan_old'
   docker compose exec -T db psql -U dukkan -d postgres -c 'ALTER DATABASE dukkan_restored RENAME TO dukkan'
   ```

5. **See what the after-restore script would do.** This only looks: nothing is written.

   ```bash
   export IMAGE_TAG="$(docker inspect -f '{{.Config.Image}}' dukkan-jo | sed 's/.*://')"
   docker compose run --rm --no-deps -v "$PWD/scripts:/app/scripts:ro" app node scripts/after-restore.mjs
   ```

   Check that the first line shows about as many accounts as you expect, and a newest account close to the copy's date.

6. **Run it for real**, with `--write` at the end:

   ```bash
   docker compose run --rm --no-deps -v "$PWD/scripts:/app/scripts:ro" app node scripts/after-restore.mjs --write
   ```

   It first watches the database for a little over a minute, and writes nothing when anything else is connected to it.

   It must run before the app starts, and never after: 15 seconds after its start the app goes on with every email the
   copy still has waiting. The script ends the campaigns that were being sent, keeps cart reminders to baskets changed
   from now on, closes the next-order code emails still waiting (the codes keep working), and signs everyone out:
   merchants, shoppers and staff.

   It does not cover the notices about a plan or the free start (ending, late, orders paused): a store that got one after
   the copy was made may get it once more.

7. **Read the three lists it prints** and write down what is wrong in them: who can sign in to Diwan, the suspended
   stores, and the pictures last taken down.

8. **Start the app** and check that it answers `{"ok":true}`:

   ```bash
   docker compose start app
   curl -s http://localhost:3000/api/health
   ```

   Then turn the deploy on again (the same menu, "Enable workflow"). If something was merged meanwhile, press "Run
   workflow" there on `main`: what was merged while it was off is not deployed by itself.

9. **Right after, in Diwan:** do again what step 7 showed is missing (switch the staff member off, suspend the store, take
   the picture down).

10. **Tell the merchants** the time the copy was made: what they changed after it has to be done again, a password changed
    after it is the old one again, and customers who unsubscribed after it may have to do so again. Send no campaigns for
    a day.

11. When nothing in the old database is needed any more, delete it:

    ```bash
    docker compose exec -T db dropdb -U dukkan dukkan_old
    ```

## A server that must never start empty

With `DATABASE_MUST_HAVE_DATA=on` the app does not work on a database without any account in it: it makes no tables, the
log says why, and `/api/health` answers 503. The health check looks each time, so a database that comes back empty while
the app runs is noticed too. Without the setting, a lost disk would look like a brand new, healthy Bastah with no stores.
It is off when not set. Turn it on once the first real store exists, and off only for a new installation.

`docker-compose.yml` has to pass it to the app, under the app's `environment`:

```yaml
DATABASE_MUST_HAVE_DATA: ${DATABASE_MUST_HAVE_DATA:-}
```
