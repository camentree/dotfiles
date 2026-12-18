# Seed data

What every branch database starts with, how to add the state a task needs, and how the seed itself is rebuilt.

## What the seed holds

`seed` is a template database holding the general org. `august-app start` adds the second org to a database that lacks it (`bin-local/dev` on its own does not: run `august-data fill`). The ids are what the groups json for `bin-local/users` scopes to:

| Org | For | Communities |
| --- | --- | --- |
| 30 August Communities | general, ordinary data | 135 Oak River Villas, 136 Devonshire Estate Homes, 137 eMAR Villa, 138 eMAR Only Villa |
| 100 Special Cases | one resident per unusual state, free to change | 1000 Special Cases Villa (California), 1001 Special Cases Virginia |

Databases made before 2026-12-16 hold five orgs instead (24, 30, 31, 32, 33), the last two being copies of 30 and 31: `august-data fill` adds Special Cases there too, under the next free ids, which it prints.

The seed also holds rooms, residents, prospects, contacts, billing sources, medications, the two superuser rows and four service accounts (see `users.md`). Cloning the seed takes under a second, so every agent starts from the same data without running the seed scripts. Nothing added to your database touches the seed or any other agent.

## Special cases and flags

`~/Projects/dotfiles/claude/scripts/august-data`, from inside the worktree (or with `--worktree=<path>`), against its running app:

| Command | Does |
| --- | --- |
| `august-data cases` | lists the states: no Self contact, own responsible person, linked couple, invalid telecoms, readmitting, overdue prospect and so on |
| `august-data case <name>` | makes one more resident in that state and prints its page, so you can change it freely |
| `august-data fill` | makes the org and every case it lacks; run again, it adds nothing |
| `august-data users` | prints a link that signs in as each user below, and puts their roles back if they were changed |
| `august-data flags [text]` | lists flags and where each is on |
| `august-data flag <name> on\|off` | sets it for Special Cases Villa; `--facility=<id>` for another community, `--everyone` for all (`default --everyone` undoes that) |

A state worth having again goes in its `CASES` table: a function that builds it, a family name that says what it is, and a line of description.

## Users to sign in as

Each is `camen+<name>@augusthealth.com`. In the browser, add `?mock_user=camen%2B<name>@augusthealth.com` to any page (the `+` has to be `%2B`); for the API, `august-app status --user=camen+<name>@augusthealth.com` prints a token. They are rows in the local database only, with no Cognito account or password, so they work with AWS signed out and do not work on a real login form.

| Name | Role | Sees |
| --- | --- | --- |
| `owner` | Owner | all of orgs 30 and 100 |
| `director`, `staff`, `sales`, `nurse`, `frontdesk`, `billing`, `socialworker`, `physician` | that role | Oak River Villas (135) and Special Cases Villa (1000) |
| `floatroom` | Staff | one resident only, the Complete case |
| `responsible` | Responsible person | the Fullprospect case |
| `contributor` | Contributor | the Fullprospect case |
| `signer` | External signer | the Complete case |

`responsible`, `contributor` and `signer` start with no tasks: share or assign one first. For a superuser use `camen@augusthealth.com`. The first two rows' users are in the `seed` template, with their org 30 access; `august-data fill` adds the Special Cases access and the other four. After rebuilding the seed, `august-app start` makes them all.

## Data for one test

When no case has the exact state you need, add it through the API against your own port. The backend's `demo-data` package already has a client and fake-data builders:

```python
# demo-data/scratch_scenario.py, run with `bin/python scratch_scenario.py http://localhost:<PLAY_HTTP_PORT> --email camen@augusthealth.com`
import demo_data
from cli import Cli

api = Cli().parse_args().api
org_id = api.list_orgs()[0]["id"]
facility_id = api.list_facilities(org_id)[0]["id"]
person = demo_data.fake_person(fill=True)
person["residentStatus"] = "RESIDENT_STATUS_CURRENT_RESIDENT"
person_id = api.create_person(org_id, facility_id, person)
api.create_billing_source(org_id, facility_id, person_id, demo_data.fake_billing_source())
```

`api.py` has a method per endpoint the seed uses; `demo_data.py` has a `fake_*` builder per resource. `push_demo_data.py --add-facility -f` adds one more populated community to the first org. Prefer the API over SQL: it runs the same validation as the frontend, and IDs stay consistent. Direct SQL is fine for state the API cannot reach, through `docker exec -it db psql -U postgres <name>`.

Data the UI can't create, from the frontend: Oak River Villas offers no immunization upload type, so make one from the signed-in page with `evaluate_script`, importing the app's own API module by its served path, e.g. `await import('/@fs/<worktree>/frontend/src/app/api/immunizations.ts')` then `createImmunization` and `attachImmunization`; the module shares the app's authed client. The served root is `src/`, so `/src/...` paths 404.

## Rebuilding the seed

`seed` is a snapshot, never built by the script. `bin-local/dev seed` drops it and clones `generations`; `bin-local/dev seed <branch>` stops that branch's servers and clones its database instead, which is how new evolutions get into the seed. The data comes from whatever the source holds: `generations` is populated once by hand. Run the server with no sandbox block in `.env` so it points at `generations`, then `cd demo-data && bin/python push_demo_data.py -b -f --email camen@augusthealth.com http://localhost:<PLAY_HTTP_PORT>` (`-f` without `-b` for the full random volume), and ctrl-c the server. The source is `generations` rather than an empty database because evolution 294 creates a cluster-wide Postgres role that already exists, so a database starting from zero can never get past it. The source must have no open connections during the clone; `seed` fails saying so rather than guessing which server holds them. Existing branch databases are copies, so re-seeding changes only what the next `start` gets.

- `push_demo_data.py -f` on a database that already has the orgs creates every one of them again under the same names: that is where orgs 32 and 33 came from. Never run it twice on the same database.
- `generations` still holds Org 24 and Oakland Communities, so after `bin-local/dev seed` run `docker exec -i db psql -U postgres -d seed < ~/Projects/dotfiles/claude/skills/august/trim-seed.sql`, which removes orgs 24, 31, 32 and 33 and everything under them.
- The seed from before 2026-12-16 is kept as `seed-before-2026-12-16`. To go back: `docker exec db psql -U postgres -c 'alter database seed rename to "seed-trimmed"' -c 'alter database "seed-before-2026-12-16" rename to seed'`.
- The `master` database from before then is `master-before-2026-12-16`. To go back, stop master, then `docker exec db psql -U postgres -c 'alter database master rename to "master-two-orgs"' -c 'alter database "master-before-2026-12-16" rename to master'` (skip the first rename if master has not been started since).
