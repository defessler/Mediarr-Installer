# Verify RomM on a live NAS

## What

Install with `ENABLE_ROMM=true` (and ROMarr on) on a real NAS. Check that RomM comes up with its admin already made, scans `Media/Games`, and shows a ROM that ROMarr grabbed.

## Why

`configure_romm` in `setup-arr-config.py` creates RomM's first admin through `POST /api/users` with the CSRF cookie and header pair, checks it with Basic auth on `/api/users/me`, and starts `scan_library` through `/api/tasks/run/`. All of that was read from RomM's source at tag `5.4.1` and pinned by `installer/test/cross-lang/romm-wiring.test.ts` against a fake RomM. None of it has run against the real container.

The parts most likely to differ live:

- RomM running as `user: PUID:PGID` instead of root. The image supports it (nginx skips its own privilege drop), but every folder it writes has to be PUID-owned first.
- MariaDB reading its `*_FILE` secrets from the `0600` files in `romm/secrets`.
- Whether ROMarr's platform folder names under `Media/Games` match RomM's platform slugs, so a game ROMarr files shows up under the right platform.
- `romarr_library_plan` switching ROMarr's Folder library to a RomM one in place, and ROMarr's library test then signing in to RomM.

## Done when

On a fresh install the RomM section of the log shows the admin created and a scan started. Opening `:49165` shows a login, not a setup screen, and `ARR_USERNAME`/`ARR_PASSWORD` signs in. A ROM ROMarr grabs shows up in RomM under its platform with a cover. A re-run shows the admin as skipped and ROMarr's library as a RomM one, with no duplicate.

## Notes

Upstream is github.com/rommapp/romm. MariaDB is pinned to `11.4`. The site page is `site/content/games.md`. The prep step's `PREP_SKIP_PATHS` (`installer/src/shared/prep-skip.ts`) keeps the wizard from re-owning `romm/mysql` and `romm/secrets`.
