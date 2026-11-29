---
title: "Game ROMs"
description: "ROMarr finds and files game ROMs. RomM turns them into a library you can play in the browser."
lede: "The Sonarr pattern, pointed at game ROMs, with a Plex for games on top."
group: "Using your stack"
order: 12
---
This page covers ROMarr and RomM and how to set them up, plus Compressatorium for [decompressing games](#decompressing-games).

ROMarr is an *arr for game ROMs. You add a game to its Wanted list. It searches your indexers through Prowlarr, sends the best release to qBittorrent or SABnzbd, and files the finished ROM under `Media/Games/<platform>`.

RomM is where you play them. It's to games what Plex is to movies. It scans `Media/Games`, matches each file to a game, pulls in covers and descriptions, and plays most retro platforms right in your browser. See [RomM: Your Game Library](#romm-your-game-library) below.

> **In one sentence:** turn on ROMarr and RomM, add a game to ROMarr's Wanted list, and play it in RomM once it lands.

Both are opt-in and off by default, like everything on the reading page. Both are also marked beta. We've tested the wiring against each project's own source. Neither has run on a live NAS yet. Expect a rough edge or two.

## Turning It On

Tick "ROMarr" under "Games" on the Configure screen. You can also set `ENABLE_ROMARR=true` in the NAS's `.env` and re-run. It answers on `http://<NAS-IP>:49162`.

The first thing to do after install is open it, because of how its login works:

- If you set `ARR_PASSWORD`, ROMarr uses it. Log in with that.
- If you left `ARR_PASSWORD` blank, the first person to open ROMarr's web UI sets its password. Open it straight after install so that person is you.

Note: `ARR_PASSWORD` only seeds the login once. Change it later and ROMarr keeps the old one until you change it in ROMarr's own settings too.

## What the Installer Sets Up

The installer sets up nearly everything ROMarr needs. There's very little to finish by hand.

- Prowlarr - Added as ROMarr's indexer, with Prowlarr's real API key. Every tracker you've added to Prowlarr is searchable from ROMarr.
- qBittorrent - Added as a download client when you have qBittorrent on, with the `romarr` category. It goes through the VPN like the rest of your torrents.
- SABnzbd - Added as a download client when you have SABnzbd on. The installer also creates its `romarr` category.
- Path mappings - Two mappings so ROMarr can find what the download clients finished: `/downloads = /data/Downloads/Torrents` for qBittorrent and `/data/complete = /data/Downloads/Usenet/complete` for SABnzbd.
- Library - A plain folder library at `Media/Games`. ROMarr makes the per-platform folders under it as it files things. If ROMarr comes up with no library at all, the installer adds this one.
- Usenet provider - Nothing to set in ROMarr. It downloads through SABnzbd, which already has the provider you gave the installer.

After writing those, the installer asks ROMarr to test each one, the same check as the "Test" button in its settings. You'll see a line per link in the install log. A saved link that doesn't answer shows up as a warning with ROMarr's own reason.

A re-run rewrites those entries, which is how a changed Prowlarr key or `QBITTORRENT_PASS` gets fixed. It only touches the entries it made. If you've added your own Prowlarr or your own qBittorrent on another host, the installer leaves yours alone and doesn't add a second one.

### Covers and Descriptions Need a Key From You

This is the one part the installer can't do alone. ROMarr gets covers, descriptions, and ratings from metadata providers, and every one of them needs a key of your own. Without any, games still download and file correctly. They show up as bare titles, and ROMarr's Discover shelf stays empty.

Give the installer whichever keys you have, under Games on the Configure screen, and it writes them into ROMarr:

- `ROMARR_RAWG_KEY` - RAWG. The key is [free](https://rawg.io/apiv2), but RAWG asks you to describe what you'll use it for before it hands one out. "A self-hosted game library on my home NAS" is an honest answer.
- `ROMARR_IGDB_CLIENT_ID` and `ROMARR_IGDB_CLIENT_SECRET` - IGDB. Both come from a [Twitch developer application](https://dev.twitch.tv/console/apps), and it needs both.
- `ROMARR_STEAMGRIDDB_KEY` - SteamGridDB. Box art only, for games the others had no cover for.

You can also add them later in ROMarr under Settings -> Metadata. ScreenScraper is set there too. It needs developer credentials you apply for, so the installer doesn't collect them.

### Why It's Wired Differently

Mylar3 is a Prowlarr Application. Prowlarr pushes your indexers into it. ROMarr can't work that way. Prowlarr supports exactly seven application types and none of them is a game app. So the link runs the other way. ROMarr holds a Prowlarr entry with Prowlarr's address and key.

ROMarr can also read those settings from environment variables. It only reads them on its very first boot, though. On a fresh install Prowlarr's key doesn't exist yet at that point. That route would store an empty key for good. The installer sets them through ROMarr's API after Prowlarr is up instead.

## Being Straight About Coverage

General-purpose indexers carry very little in the way of ROMs. Most of what ROMarr finds comes from trackers you add to Prowlarr yourself. Which ones you add is your call. Expect a much lower hit rate than Sonarr gives you for TV, at least until you've added a source that carries games.

Whether a given ROM is yours to download is also your call, not ours. The installer adds no game-specific sources for you.

## RomM: Your Game Library

Tick "RomM" under "Games" on the Configure screen, or set `ENABLE_ROMM=true` and re-run. It answers on `http://<NAS-IP>:49165`.

What you get:

- A library - Every game in `Media/Games` with its cover, screenshots and description, sorted by platform.
- Play in the browser - Most retro consoles run right in the page, through EmulatorJS. Nothing to install on the device you play on.
- Saves on the NAS - Saves and save states live in RomM, so you can pick a game up on another device.
- Other devices - Handhelds and emulator frontends can pull games straight from it.

### What the Installer Sets Up

- Your login - RomM's admin is your arr username (or `admin` if you didn't set one) with `ARR_PASSWORD`. You sign straight in, with no setup screen. RomM wants a password of 6 or more characters. With a shorter one the installer warns and leaves the admin for you to create on RomM's first screen.
- The library - `Media/Games` is mounted where RomM expects its ROMs, so the `<platform>` folders ROMarr makes are the ones RomM reads. A first scan runs straight after install.
- New games - RomM watches the folder and scans again a few minutes after anything changes. There's a nightly rescan too, as a net under both.
- The ROMarr link - With ROMarr on, ROMarr's library becomes a RomM one. ROMarr then tells RomM about each game it imports and links to the game's RomM page. If you set up your own library in ROMarr, the installer leaves it alone.
- Metadata - Hasheous and LaunchBox need no account, so games get matched and get covers with no keys at all. LaunchBox's data downloads overnight, so expect better matches after the first night. The IGDB and SteamGridDB keys from the section above go to RomM as well.
- Its database - RomM keeps its library in its own MariaDB container. The passwords are generated for you into `romm/secrets` in your install directory. They never go into `.env`, and they're never changed, because MariaDB only reads its password once.

RomM works without ROMarr too. Copy ROMs into `Media/Games/<platform>` yourself and it picks them up. The platform folder names are RomM's short names, like `snes`, `gba`, `n64` or `psx`. RomM's [folder structure docs](https://docs.romm.app/latest/Getting-Started/Folder-Structure/) list them all.

Note: we haven't yet checked that every platform folder name ROMarr writes matches the one RomM reads. ROMarr was built against RomM first, so they should line up. If a platform shows up empty in RomM, that's the first thing to look at.

## Decompressing Games

A lot of games arrive compressed. Switch games come as NSZ or XCZ, disc games as CHD, GameCube and Wii games as RVZ. Most emulators read those fine. Some recomps and tools want the plain NSP, XCI, ISO or BIN/CUE instead.

ROMarr unpacks zip, 7z and RAR on its own. For the rest it hands the file to Compressatorium, which we install for you as an opt-in. Tick "Compressatorium" under "Games" on the Configure screen, or set `ENABLE_COMPRESSATORIUM=true` and re-run. Without it, ROMarr skips those files and says so in its report.

### What the Installer Sets Up

- The link to ROMarr - ROMarr gets Compressatorium's address and a token, both generated into `.env` by `setup.sh`. The install log checks that the token works.
- The same folder in both - `Media/Games` is mounted at `/data/Media/Games` in both containers. ROMarr sends Compressatorium a path. Both have to agree on what it points at.
- ROMarr's decompress folder - Set to the whole library. ROMarr's own settings page has no field for it.
- A gentle pace - One job at a time, at low CPU and disk priority. A big CHD won't stall Plex.

Compressatorium has its own web UI on `http://<NAS-IP>:49166` for converting a file by hand. Sign in as `admin` with the `COMPRESSATORIUM_TOKEN` value from `.env`.

### Switch Needs Your Keys

NSZ and XCZ can't be unpacked without `prod.keys` from a Switch you own. None ship with the stack. Copy your file into the `compressatorium/keys` folder of your install directory, then restart the `compressatorium` container. The install log tells you when the keys are missing.

### Running It

ROMarr → Tasks → Decompress is a preview. It lists what would happen to each file across the library and changes nothing. ROMarr makes that button a dry run on purpose, so a stray click can't start hours of work.

The real run is the helper script on the NAS. It's a dry run too unless you add `--apply`. Give it one game, one platform, or nothing for the whole library:

```
sudo bash /volume1/docker/media/scripts/romarr-decompress.sh "switch/Super Mario Odyssey"
sudo bash /volume1/docker/media/scripts/romarr-decompress.sh --apply "switch/Super Mario Odyssey"
sudo bash /volume1/docker/media/scripts/romarr-decompress.sh --apply switch
sudo bash /volume1/docker/media/scripts/romarr-decompress.sh --apply
```

The folder is relative to `Media/Games`, or a full path under it. The script refuses anything outside `Media/Games`. It prints a line per file and a count at the end. Add `--json` for ROMarr's full report.

It keeps the compressed originals. You'll have both copies until you clean up. Add `--delete-originals` to have ROMarr remove a file once every output from it matched an entry in ROMarr's DATs. A game with no DAT match keeps its original.

Note: we've built this against ROMarr's and Compressatorium's source, not yet against a live NAS. If a decompress fails, the install log and the script's report are the first places to look.

## Or Just Drop Files In

`Media/Games` works as a plain folder whether or not ROMarr is doing the finding:

```
<your data root>/Media/Games/
```

ROMarr can also file into Gaseous or Retrom, under its own Settings → Libraries. We don't install either. You'd point ROMarr at one you already run.

## If Something Looks Wrong

- ROMarr finds nothing at all - The Prowlarr link didn't land. The install log says so with a warning. Re-run the configure step. You can also add it by hand under ROMarr → Settings → Indexers with `http://prowlarr:9696` and the key from Prowlarr → Settings → General.
- Downloads finish but never import - Look at the path mappings under ROMarr → Settings → General. They should match the two in the list above.
- The tile is grey on the Done screen - ROMarr loads its platform catalog on first boot. Give it a minute and re-check.
- RomM's tile is grey - RomM waits for its database, then runs its migrations, on first boot. That takes a minute or two. Re-check before you go digging.
- RomM shows a setup screen instead of a login - The installer couldn't create the admin, and the install log says why. Usually `ARR_PASSWORD` is shorter than 6 characters. Create the admin on that screen, then link ROMarr to it under ROMarr → Settings → Libraries.
- A game is in `Media/Games` but not in RomM - Its folder name probably isn't one RomM knows. Rename the platform folder to RomM's short name, or map the folder to a platform in RomM's library settings.
- Decompress in Tasks ends immediately - That button only previews. With no decompress folder set it has nothing to preview, so turn Compressatorium on and re-run. To decompress for real, use `romarr-decompress.sh --apply`. For Switch games, check that `prod.keys` is in `compressatorium/keys`.
- The install log says Compressatorium refused ROMarr's token - Restart both containers so they read the same `COMPRESSATORIUM_TOKEN` from `.env`.
