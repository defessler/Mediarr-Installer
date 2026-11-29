# Verify Compressatorium on a live NAS

## What

Install with `ENABLE_COMPRESSATORIUM=true` (and ROMarr on) on a real NAS. Check that ROMarr's Decompress hands an NSZ and a CHD to Compressatorium and gets back an NSP and an ISO or BIN/CUE beside the originals.

## Why

The wiring was read from ROMarr's source at `a9bb5c3` and Compressatorium's at `76180a5`, and pinned by `installer/test/cross-lang/romarr-decompress.test.ts`. None of it has run against the real containers. The user's report was that Decompress "ends immediately". With no `decompress_path` the Tasks button has nothing to preview, and it's a dry run in any case (ROMarr's `ui.py` sends `dry_run=true`), so the real run goes through `romarr-decompress.sh`.

The parts most likely to differ live:

- Compressatorium running as PUID:PGID with `COMPRESSATORIUM_VOLUMES=/data/Media/Games`, and writing its output next to the input under that path.
- ROMarr reading `COMPRESSATORIUM_URL` and `COMPRESSATORIUM_API_KEY` from its env, ahead of any plugin settings in its UI.
- `_romarr_set_decompress_path` stopping ROMarr, editing `romarr.json`, and ROMarr keeping the unknown `decompress_path` key on its next save.
- Switch tools coming up once `prod.keys` sits in `compressatorium/keys`, after a restart only.
- `romarr-decompress.sh` reaching ROMarr's API through `docker exec`, and a long CHD job finishing inside its 6 hour timeout.

## Done when

On a fresh install the log shows ROMarr's decompress folder set and "ROMarr can reach it" with a tool count. With `prod.keys` in place the `nsz` tool shows as ready. `romarr-decompress.sh --apply "switch/<Game>"` writes an NSP next to the NSZ, and the Tasks button previews the library without changing anything. A re-run shows the decompress folder as skipped. Turning Compressatorium off and re-running clears the folder.

## Notes

Upstream is github.com/pacnpal/compressatorium. The site section is "Decompressing Games" in `site/content/games.md`. The API drop of `decompress_path` is written up in `docs/gotchas.md`.
