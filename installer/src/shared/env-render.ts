// Render the user-facing form values into a .env file. Mirrors the
// keys in nas/.env.example exactly. Anything not collected by the
// wizard is either omitted (auto-discovered later by setup-arr-config.py)
// or emitted with a documented default.

import { findVpnProvider, findVpnProviderOrNull } from './vpn-providers.js'

export interface EnvFormValues {
  // ── Service selection
  /** Per-user-facing-service opt-out flags. setup.sh translates these
   *  into COMPOSE_PROFILES so `docker compose up -d` only starts what
   *  the user wants. Default-on: profiles created before this field
   *  existed get every service (back-compat).
   *
   *  prowlarr + flaresolverr are intentionally ungated — they're cheap
   *  to run and Prowlarr is the indexer manager every arr depends on
   *  for indexers. gluetun is tied to qBittorrent's "torrenting" profile,
   *  so disabling qbittorrent also tears down the VPN sidecar. */
  ENABLE_PLEX?: string          // plex + tautulli + seerr (grouped — Tautulli/Seerr need Plex)
  ENABLE_SONARR?: string        // TV automation
  ENABLE_RADARR?: string        // Movies automation
  ENABLE_LIDARR?: string        // Music automation
  ENABLE_BAZARR?: string        // Subtitles (depends on sonarr/radarr at runtime)
  ENABLE_QBITTORRENT?: string   // Torrent client + gluetun VPN sidecar (when VPN_ENABLED)
  ENABLE_SABNZBD?: string       // Usenet client
  ENABLE_HOMEPAGE?: string      // Dashboard
  ENABLE_RECYCLARR?: string     // Quality-profile sync for sonarr/radarr
  ENABLE_UNPACKERR?: string     // Auto-extract archives in downloads
  ENABLE_FLARESOLVERR?: string  // CloudFlare bypass for Prowlarr indexers (default-on; off on arm64 — deprecated + crashes on ARM)
  /** Soulseek: slskd (Soulseek daemon, routed through the VPN like
   *  qBittorrent) + soularr (Lidarr ↔ slskd bridge). OPT-IN — the ONLY
   *  default-OFF service. A missing key means OFF; emitted via
   *  isOptInEnabled, NOT isEnabled, so existing pre-Soulseek installs
   *  don't silently turn it on. Requires ENABLE_LIDARR. */
  ENABLE_SOULSEEK?: string
  // ── TRaSH Guide profile selection
  /** Which Sonarr quality profile Recyclarr should sync from TRaSH
   *  Guides. setup-arr-config.py's render_recyclarr_config() reads this
   *  to pick the right `include:` template list. Recognised values:
   *    'web-1080p'        (default — most users)
   *    'web-2160p'        (4K web releases)
   *    'bluray-1080p'     (1080p Bluray)
   *    'bluray-2160p'     (4K REMUX + Bluray)
   *    'anime'            (anime-specific scoring)
   *  Power users can hand-edit recyclarr.yml — these picks just seed
   *  it. Missing = default. */
  TRASH_SONARR_PROFILE?: string
  /** Which Radarr quality profile Recyclarr should sync. Recognised:
   *    'hd-bluray-web'    (default — 1080p HD Bluray + WEB)
   *    'uhd-bluray-web'   (4K Bluray + WEB)
   *    'remux-web-2160p'  (top-tier 4K REMUX)
   *    'anime'            (anime-specific scoring) */
  TRASH_RADARR_PROFILE?: string

  // ── Identity
  PUID: string
  PGID: string
  TZ: string
  LAN_IP: string

  // ── Paths (NAS-family-portable)
  /** Where the wizard installs its compose stack — config dirs for
   *  every container live under this. Defaults per family:
   *    Synology: /volume1/docker/media
   *    Unraid:   /mnt/user/appdata/mediarr
   *    QNAP:     /share/Container/mediarr
   *    Generic:  /opt/mediarr
   *  docker-compose.yml references ${INSTALL_DIR}/<container>/config. */
  INSTALL_DIR?: string
  /** Where the user's media + downloads tree lives. Bind-mounted into
   *  every arr / qbittorrent / sabnzbd container as /data. Defaults
   *  per family:
   *    Synology: /volume1/Data
   *    Unraid:   /mnt/user/data
   *    QNAP:     /share/Data
   *    Generic:  /srv/data */
  DATA_ROOT?: string

  /** Container-runtime socket override. Empty for normal Docker (compose
   *  files default to /var/run/docker.sock). Set to a Podman socket path
   *  when Podman is the runtime — setup.sh exports it as DOCKER_HOST so the
   *  `docker` client + compose talk to Podman, and the compose bind mounts
   *  use it via ${DOCKER_SOCK:-/var/run/docker.sock}. */
  DOCKER_SOCK?: string

  // ── Media server
  /** Which media server to deploy: 'plex' (default) or 'jellyfin'.
   *  Mutually exclusive — setup.sh activates the matching compose
   *  profile. ENABLE_PLEX stays the on/off master for the media-server
   *  group (server + request manager) regardless of which one runs. */
  MEDIA_SERVER?: string
  /** Request-manager container image. Derived from MEDIA_SERVER by
   *  renderEnv (jellyseerr for Jellyfin — a superset fork that supports
   *  Plex AND Jellyfin; seerr for Plex). Emitted so the .env is self-
   *  contained for `docker compose`. */
  SEERR_IMAGE?: string

  // ── Plex
  PLEX_CLAIM?: string

  // ── Jellyfin
  /** Jellyfin API key (Dashboard → API Keys), pasted after the first-run
   *  setup at http://<NAS>:8096 so setup-arr-config.py can wire arr →
   *  Jellyfin library scans and the request manager. Blank until the
   *  user generates one. Ignored when MEDIA_SERVER=plex. */
  JELLYFIN_API_KEY?: string

  // ── ARR Web UI auth (applied by setup-arr-config.py)
  ARR_USERNAME?: string
  ARR_PASSWORD?: string

  // ── qBittorrent
  QBITTORRENT_USER: string
  QBITTORRENT_PASS: string

  // ── Soulseek (slskd + soularr) — only used when ENABLE_SOULSEEK=true
  SLSKD_USER?: string           // Soulseek network username
  SLSKD_PASS?: string           // Soulseek network password
  /** Internal shared secret between the slskd and soularr containers
   *  (X-API-Key) — NOT a Soulseek credential. Left blank by default;
   *  setup.sh auto-generates and persists one to .env when ENABLE_SOULSEEK
   *  is on and this is empty, so the user never has to invent it. A value
   *  typed in the wizard still round-trips and wins. 16–255 chars. */
  SLSKD_API_KEY?: string
  SOULARR_INTERVAL?: string     // soularr loop seconds (default 300)

  // ── Playlist Sync (SiriusXM → Plex) — only used when
  //    ENABLE_PLAYLIST_SYNC=true. OPT-IN like Soulseek (isOptInEnabled).
  /** Whether to install the Playlist Sync worker. A missing key counts as
   *  OFF; emitted via isOptInEnabled so a pre-feature .env never gains it. */
  ENABLE_PLAYLIST_SYNC?: string
  /** A SECOND free Soulseek account — slskd holds the stack's one session,
   *  Soulseek allows one per account, so Playlist Sync needs its own. */
  PLAYLIST_SLSK_USER?: string
  PLAYLIST_SLSK_PASS?: string
  /** Comma list of xmplaylist channel slugs (e.g. octane,siriusxmhits1). */
  SIRIUSXM_CHANNELS?: string
  /** Cron schedule (default 0 4 * * *). */
  PLAYLIST_SYNC_CRON?: string
  /** Preferred audio format (default flac). */
  PLAYLIST_PREF_FORMAT?: string
  /** Run one pass on container start (default true). */
  PLAYLIST_RUN_ON_START?: string
  /** SiriusXM rotation window (days) + min play-count floor (optional). */
  PLAYLIST_SXM_DAYS?: string
  PLAYLIST_SXM_MIN_PLAYS?: string
  /** Keep permanent monthly Top-50 archive playlists per SiriusXM station (default on). */
  PLAYLIST_MONTHLY_ARCHIVE?: string

  // ── Live TV & DVR (Dispatcharr) — only used when ENABLE_DISPATCHARR=true.
  //    OPT-IN like Soulseek (isOptInEnabled).
  /** Whether to install Dispatcharr: an IPTV/live-TV manager that shows up to
   *  Plex/Jellyfin as an HDHomeRun tuner and records with its OWN DVR into
   *  Media/Recordings (so recording works even without a Plex Pass). A missing
   *  key counts as OFF; emitted via isOptInEnabled so a pre-feature .env never
   *  gains this heavy (Django+Postgres+Redis all-in-one) service on upgrade. */
  ENABLE_DISPATCHARR?: string
  /** Dispatcharr web-UI admin login. setup-dispatcharr.py creates this account
   *  on first boot via the one-time /api/accounts/initialize-superuser/ call,
   *  then authenticates with it to pre-seed channel packs + EPG. */
  DISPATCHARR_ADMIN_USER?: string
  DISPATCHARR_ADMIN_PASS?: string
  /** Comma list of LIVETV_PACKS ids to pre-seed (free ad-supported FAST
   *  services). Empty = seed nothing; the user adds their own sources in the
   *  Dispatcharr UI instead. */
  LIVETV_CHANNEL_PACKS?: string

  // ── Storage analysis (LibrARRian) — OPT-IN like Soulseek (isOptInEnabled).
  /** Whether to install LibrARRian: a sidecar that reports which media is
   *  eating the array, at what quality, and (with Tautulli/Jellyfin) what has
   *  never been played. Needs no credentials of its own — it reads the arr API
   *  keys already in .env. A missing key counts as OFF. */
  ENABLE_LIBRARIAN?: string
  /** Whether LibrARRian may CHANGE things (set a quality profile, trigger a
   *  search, delete a file through the arr) as well as report on them, i.e.
   *  write mode. ON by default, and evaluated with isEnabled (default-on),
   *  NOT isOptInEnabled — only an explicit false/0/no/off turns it off. Keep
   *  that in step with actions_enabled() in librarian.py. It stays a separate
   *  key from ENABLE_LIBRARIAN so a LAN you don't fully trust can run the
   *  report read-only without giving up the report itself. */
  LIBRARIAN_ALLOW_ACTIONS?: string
  /** Per-run cap on how many items one action may touch (default 25). */
  LIBRARIAN_MAX_BATCH?: string

  // ── Reading libraries (Komga + Kavita) — OPT-IN like Soulseek.
  /** Whether to install Komga: a reader for Media/Comics + Media/Manga on
   *  ${LAN_IP}:49158. Reads files off disk and downloads nothing, so it needs
   *  no credentials. A missing key counts as OFF. Independently gated from
   *  Kavita below — the two split by format rather than overlapping, since
   *  Komga has no ebook support at all. */
  ENABLE_KOMGA?: string
  /** Whether to install Kavita: an ebook reader for Media/Books on
   *  ${LAN_IP}:49157, with KOReader progress sync and send-to-Kindle. Same
   *  no-credentials, missing-key-is-OFF rules as Komga. */
  ENABLE_KAVITA?: string

  // ── Reading acquisition (Mylar3 + Shelfmark) — OPT-IN like Soulseek.
  /** Whether to install Mylar3: comic automation on ${LAN_IP}:49159. A native
   *  Prowlarr Application, so it uses the indexers already configured here and
   *  hands transfers to SABnzbd/qBittorrent. Needs a free ComicVine key pasted
   *  into its own UI post-install. A missing key counts as OFF. */
  /** Free ComicVine API key (comicvine.gamespot.com/api). Optional, but
   *  without it Mylar3's search renders a BLANK PAGE — it returns early with
   *  no body rather than showing an error — so it is worth collecting up
   *  front instead of leaving as a post-install step nobody discovers. */
  MYLAR_COMICVINE_KEY?: string
  ENABLE_MYLAR?: string
  /** Whether to install LazyLibrarian: author tracking on ${LAN_IP}:49160,
   *  also a native Prowlarr Application. Not recommended since v0.33.0, when
   *  Shelfmark took over. setup-arr-config.py writes its built-in
   *  direct-download and IRC providers OFF. A missing key counts as OFF. */
  ENABLE_LAZYLIBRARIAN?: string
  /** Whether to install Shelfmark: a search-and-request page for ebooks and
   *  audiobooks on ${LAN_IP}:49163. The recommended book service since
   *  v0.33.0. A
   *  Prowlarr client, not a Prowlarr Application, so setup-arr-config.py
   *  writes Prowlarr's URL and key into it along with both download clients.
   *  Its direct-download sources stay off. A missing key counts as OFF. */
  ENABLE_SHELFMARK?: string

  // ── Audiobooks + podcasts (Audiobookshelf) — OPT-IN like Soulseek.
  /** Whether to install Audiobookshelf: a library and player for audiobooks
   *  and podcasts on ${LAN_IP}:49161, with its own iOS and Android apps. A
   *  library rather than a downloader — the one thing it fetches on its own is
   *  podcasts, straight from RSS. A missing key counts as OFF. */
  ENABLE_AUDIOBOOKSHELF?: string
  /** Whether to install ReadMeABook: audiobook requests and series/author
   *  watching on ${LAN_IP}:49164, importing into the folder Audiobookshelf
   *  reads. Configured in its own first-run wizard, not by the installer. A
   *  missing key counts as OFF. */
  ENABLE_READMEABOOK?: string

  // ── Game ROMs (ROMarr) — OPT-IN like Soulseek.
  /** Whether to install ROMarr: game ROM automation on ${LAN_IP}:49162. Not a
   *  Prowlarr Application, so setup-arr-config.py points it at Prowlarr and the
   *  download clients through ROMarr's own API instead. A missing key counts
   *  as OFF. */
  ENABLE_ROMARR?: string
  /** ROMarr's metadata providers. All optional. Without one ROMarr still
   *  finds and files games, but nothing has a cover or a description. RAWG is
   *  a free key, IGDB is a Twitch application's client id AND secret (both or
   *  neither), SteamGridDB is a free key that only fills in missing box art.
   *  setup-arr-config.py writes whichever are set into ROMarr over its API. */
  ROMARR_RAWG_KEY?: string
  ROMARR_IGDB_CLIENT_ID?: string
  ROMARR_IGDB_CLIENT_SECRET?: string
  ROMARR_STEAMGRIDDB_KEY?: string
  /** Whether to install RomM: the game library and in-browser player on
   *  ${LAN_IP}:49165, plus its MariaDB. setup-arr-config.py creates its admin
   *  from ARR_USERNAME/ARR_PASSWORD and links ROMarr to it. Its database
   *  secrets are generated into files on the NAS, never into .env. A missing
   *  key counts as OFF. */
  ENABLE_ROMM?: string
  /** Whether to install Compressatorium: game image (de)compression on
   *  ${LAN_IP}:49166, which ROMarr's Decompress hands CHD/NSZ/RVZ files to.
   *  A missing key counts as OFF. */
  ENABLE_COMPRESSATORIUM?: string
  /** Shared secret between Compressatorium and ROMarr, and the password for
   *  Compressatorium's web UI. Generated by setup.sh when blank. */
  COMPRESSATORIUM_TOKEN?: string
  /** Where ROMarr reaches Compressatorium. Derived by setup.sh from
   *  ENABLE_COMPRESSATORIUM, never typed. */
  COMPRESSATORIUM_URL?: string

  // ── SABnzbd usenet provider (optional — added on first install)
  USENET_HOST?: string
  USENET_PORT?: string
  USENET_USER?: string
  USENET_PASS?: string
  USENET_CONNECTIONS?: string
  USENET_SSL?: string         // '1' or '0'
  USENET_NAME?: string

  // ── VPN
  /** When 'false', setup.sh applies docker-compose.no-vpn.yml and gluetun
   *  is skipped. qBittorrent then runs on the regular bridge network. */
  VPN_ENABLED?: string          // 'true' | 'false' — default 'false' (every renderVpnBlock path defaults it off; comment was stale)
  VPN_PROVIDER: string          // 'nordvpn' | 'protonvpn' | 'mullvad' | 'airvpn' | 'surfshark' | 'custom'
  VPN_TYPE: string              // 'wireguard' | 'openvpn'
  VPN_COUNTRIES: string         // 'United States,Canada'
  /** NordVPN-only: API token used to fetch a WireGuard private key. */
  NORDVPN_ACCESS_TOKEN?: string
  /** Generic WireGuard credentials (Gluetun reads these directly). */
  WIREGUARD_PRIVATE_KEY?: string
  WIREGUARD_ADDRESSES?: string      // tunnel address e.g. "10.2.0.2/32" — Proton, Mullvad, AirVPN
  WIREGUARD_PRESHARED_KEY?: string  // AirVPN
  /** OpenVPN credentials (Surfshark, etc.). */
  OPENVPN_USER?: string
  OPENVPN_PASSWORD?: string
  /** Free-form env block for the "Custom" provider escape hatch. */
  CUSTOM_VPN_ENV?: string
  /** Legacy field, kept for migration. New profiles use WIREGUARD_PRIVATE_KEY. */
  NORDVPN_PRIVATE_KEY?: string

  // ── Usenet indexers (paste API key to enable)
  ANIMETOSHO_API_KEY?: string
  // Free, public, no-signup indexers — added automatically. These
  // env keys are placeholders only (no fields collected), kept here
  // so the IndexerDef type-check against keyof EnvFormValues passes
  // and the Configure-screen card renders for documentation.
  NZBKING_NO_KEY?: string
  BINSEARCH_NO_KEY?: string
  // Paid usenet indexers
  NZBGEEK_API_KEY?: string
  NZBFINDER_API_KEY?: string
  DRUNKENSLUG_API_KEY?: string
  NZBPLANET_API_KEY?: string
  NZBCAT_API_KEY?: string
  DOGNZB_API_KEY?: string
  NINJACZENTRAL_API_KEY?: string
  TABULARASA_API_KEY?: string
  NZBSU_API_KEY?: string

  // ── Public torrent trackers — placeholders, no key collected.
  // Added automatically by setup-indexers.py; presence in EnvFormValues
  // lets the IndexerDef.fields type-check passes uniformly.
  NYAA_NO_KEY?: string
  SUBSPLEASE_NO_KEY?: string
  ANIDEX_NO_KEY?: string
  TOKYOTOSHO_NO_KEY?: string
  X1337_NO_KEY?: string
  THEPIRATEBAY_NO_KEY?: string
  EZTV_NO_KEY?: string
  EBOOKBAY_NO_KEY?: string
  YTS_NO_KEY?: string

  // ── Additional private trackers (TV / movies / music / general)
  BTN_API_KEY?: string
  MYANONAMOUSE_MAM_ID?: string
  MTV_API_KEY?: string
  PTP_USER?: string
  PTP_KEY?: string
  RED_API_KEY?: string
  ORPHEUS_API_KEY?: string
  TORRENTLEECH_RSSKEY?: string
  HDTORRENTS_USER?: string
  HDTORRENTS_PASS?: string
  /** RuTracker — huge Russian general tracker with deep music /
   *  discography coverage. Free account (the signup form is in
   *  Russian). Username/password auth; setup-indexers.py adds it only
   *  when BOTH are set (opt-in by credential presence, no ENABLE_ flag). */
  RUTRACKER_USER?: string
  RUTRACKER_PASS?: string

  // ── Custom user-defined indexers (JSON catalogue)
  // The wizard exposes an in-app editor for one or more user-supplied
  // Newznab-compatible indexers. Serialised as a JSON string in .env
  // so setup-indexers.py can read it without an extra IPC round-trip;
  // the wizard parses + edits it via its native object form. Empty /
  // unset = no custom entries (the default).
  CUSTOM_INDEXERS_JSON?: string

  // ── Private torrent trackers
  AVISTAZ_USER?: string
  AVISTAZ_PASS?: string
  /** AvistaZ "passkey" — find it under Profile → Profile → Passkey on
   *  the AvistaZ site. Required (Prowlarr's AvistaZ indexer rejects
   *  the add without it). The old wizard collected user + pass but
   *  NOT pid, so AvistaZ always silently skipped. */
  AVISTAZ_PID?: string
  ANIMETORRENTS_PID?: string
  HHD_API_KEY?: string
  ANIMEBYTES_USER?: string
  ANIMEBYTES_PASS?: string
  ANIMETORRENTS_USER?: string
  ANIMETORRENTS_PASS?: string
  /** IPTorrents — cookie-based auth (paste the entire session cookie
   *  string from a browser DevTools → Application → Cookies → iptorrents.com).
   *  Prowlarr's IPTorrents indexer uses cookie auth, not user/pass. */
  IPTORRENTS_COOKIE?: string

  // ── Bazarr subtitle providers
  OPENSUBTITLES_USER?: string
  OPENSUBTITLES_PASS?: string
  OPENSUBTITLESCOM_USER?: string
  OPENSUBTITLESCOM_PASS?: string
  ADDIC7ED_USER?: string
  ADDIC7ED_PASS?: string
}

const ESCAPE = (v: string) => {
  // .env consumed by docker compose: quote if value contains whitespace
  // or special chars; escape embedded backslashes, double quotes,
  // dollar signs, and backticks (the last two trigger expansion inside
  // double quotes).
  //
  // '#' is in the quote-trigger set too: an unquoted value containing '#'
  // (e.g. a password like p@ss#word) is read by the NAS-side parsers as an
  // inline comment and silently truncated at the '#'. Quoting it makes both
  // the ad-hoc grep/sed readers AND compose's own ${VAR} expansion treat the
  // '#' as data. (The readers were also fixed to only strip a whitespace-
  // anchored ' #comment'; quoting is the belt to that suspenders.)
  if (v === '') return ''
  // \n and \r are listed explicitly (already covered by \s, but spelled out
  // so a future edit to the trigger set can't silently drop them) so a value
  // carrying one is always quoted.
  //
  // A single quote (') is in the trigger set too. An unquoted value containing
  // one (e.g. a user-pinned SLSKD_API_KEY like a'b) is mis-read by the NAS-side
  // shell reader: env_val's word-splitting saw the lone ' as an open quote and
  // returned empty, so the `[ -z … ]` guard treated the key as unset and
  // silently regenerated it — clobbering the user's chosen secret. Emitting it
  // double-quoted ("a'b") makes both env_val and Python's _parse_env_value
  // round-trip it intact (a ' inside "…" is literal, so the escape body below
  // need not touch it).
  if (/[\s"'$`\\#\n\r]/.test(v)) {
    // WHY: quoting alone isn't enough for newlines — a raw \n/\r inside the
    // quotes still splits the physical line, and the NAS-side parsers read
    // .env line-by-line (read_env in setup-arr-config.py), so the tail would
    // become an unparseable orphan line. Fold them into literal \n / \r
    // escape sequences so the entry can never break across lines. Currently
    // unreachable (all fields are single-line / JSON-stringified) but guarded.
    return `"${v
      .replace(/([\\"$`])/g, '\\$1')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')}"`
  }
  return v
}

const line = (k: string, v?: string) =>
  v === undefined || v === '' ? `${k}=` : `${k}=${ESCAPE(v)}`

/** Render the VPN section of .env based on the selected provider. We
 *  always emit VPN_ENABLED / VPN_PROVIDER / VPN_TYPE / VPN_COUNTRIES
 *  so existing setup.sh / validation scripts have a stable baseline,
 *  then layer the provider's specific gluetun env vars on top via
 *  `toGluetunEnv()`. Old-NordVPN-only profiles still get
 *  NORDVPN_PRIVATE_KEY emitted (as an alias) for back-compat with
 *  shell scripts that haven't been updated. */
function renderVpnBlock(v: EnvFormValues): string[] {
  const out: string[] = [
    '# VPN — set VPN_ENABLED=true to route qBittorrent through gluetun.',
    '# Gluetun (the actual VPN client) reads VPN_SERVICE_PROVIDER + VPN_TYPE',
    '# + the per-provider credentials emitted below.',
    line('VPN_ENABLED', v.VPN_ENABLED || 'false'),
  ]
  // VPN off → skip credential emission entirely (gluetun never starts).
  if ((v.VPN_ENABLED || 'false').toLowerCase() !== 'true') {
    out.push(line('VPN_PROVIDER', v.VPN_PROVIDER || 'nordvpn'))
    return out
  }
  // Unknown but NON-empty provider (e.g. a hand-edited VPN_PROVIDER=pia that
  // env-schema's reject branch didn't catch — a non-install caller rendering a
  // partial config) → emit the user's value verbatim and STOP. Don't fall
  // through to findVpnProvider's NordVPN default, which would silently rewrite
  // VPN_PROVIDER=nordvpn and feed gluetun a NordVPN credential block, dropping
  // the user's intended provider with no warning. (An empty VPN_PROVIDER still
  // defaults to NordVPN below for legacy NordVPN-only profiles.)
  if (v.VPN_PROVIDER && !findVpnProviderOrNull(v.VPN_PROVIDER)) {
    out.push(line('VPN_PROVIDER', v.VPN_PROVIDER))
    if (v.VPN_TYPE) out.push(line('VPN_TYPE', v.VPN_TYPE))
    out.push(line('VPN_COUNTRIES', v.VPN_COUNTRIES))
    return out
  }
  const provider = findVpnProvider(v.VPN_PROVIDER)
  // The provider knows which gluetun env vars it needs and how to build
  // them from the collected form values. Compute first so the 'custom'
  // escape hatch can surface the user's pasted VPN_SERVICE_PROVIDER /
  // VPN_TYPE as the canonical keys below.
  const gluetunEnv = provider.toGluetunEnv(v)
  // VPN_PROVIDER + VPN_TYPE normally come from the registry, not the
  // user's form state — picking Surfshark must always emit
  // VPN_TYPE=openvpn even if the form's VPN_TYPE is a stale NordVPN
  // default. EXCEPTION: the 'custom' provider's whole purpose is to let a
  // power-user run a gluetun provider we don't model, so its real
  // VPN_SERVICE_PROVIDER / VPN_TYPE (parsed from the pasted CUSTOM_VPN_ENV)
  // must win — otherwise compose feeds gluetun a literal provider 'custom'
  // as wireguard (VPN_SERVICE_PROVIDER=${VPN_PROVIDER}, VPN_TYPE=${VPN_TYPE}),
  // and the escape hatch can never select any real provider.
  const isCustom = provider.id === 'custom'
  out.push(line('VPN_PROVIDER',
    isCustom ? (gluetunEnv.VPN_SERVICE_PROVIDER || provider.id) : provider.id))
  out.push(line('VPN_TYPE',
    isCustom ? (gluetunEnv.VPN_TYPE || provider.vpnType) : provider.vpnType))
  // Persist the raw pasted custom block so a re-render sourced from a saved .env
  // keeps it — otherwise CUSTOM_VPN_ENV (required when provider=custom) is
  // dropped and the next validation fails on an otherwise-valid install.
  if (isCustom && v.CUSTOM_VPN_ENV) out.push(line('CUSTOM_VPN_ENV', v.CUSTOM_VPN_ENV))
  out.push(line('VPN_COUNTRIES', v.VPN_COUNTRIES))
  for (const [k, val] of Object.entries(gluetunEnv)) {
    // Skip VPN_SERVICE_PROVIDER / VPN_TYPE / SERVER_COUNTRIES — already
    // emitted under their canonical keys above, gluetun reads either name.
    if (k === 'VPN_SERVICE_PROVIDER' || k === 'VPN_TYPE' || k === 'SERVER_COUNTRIES') continue
    out.push(line(k, val))
  }
  // Back-compat alias: setup-nordvpn.sh and older external scripts
  // still read NORDVPN_PRIVATE_KEY directly. Mirror the live WireGuard
  // key into it ONLY when provider=nordvpn (otherwise we'd leak a key
  // under a misleading name into a Proton/Mullvad/AirVPN .env).
  if (provider.id === 'nordvpn') {
    out.push(line('NORDVPN_PRIVATE_KEY', v.WIREGUARD_PRIVATE_KEY || v.NORDVPN_PRIVATE_KEY))
    out.push(line('NORDVPN_ACCESS_TOKEN', v.NORDVPN_ACCESS_TOKEN))
  }
  return out
}

/** Default-on if the field is missing or empty. Backwards-compat with
 *  profiles created before service selection existed — those .envs
 *  have no ENABLE_* keys, so we treat every service as enabled. The
 *  user explicitly opts a service OFF by setting ENABLE_FOO to any
 *  of false/0/no/off (any case).
 *
 *  CRITICAL: the disable set here MUST match the shell helpers in
 *  setup.sh (is_enabled) and the python helper in setup-arr-config.py
 *  (is_enabled). If a user types '0' in .env, every layer must agree
 *  that it means disabled — otherwise the wizard would emit
 *  ENABLE_FOO=true into a freshly-rendered .env (renderer treats '0'
 *  as enabled) while setup.sh skips the service (treats '0' as
 *  disabled), leaving the user wondering why their .env says yes but
 *  the install says no. */
export const ENABLE_DISABLED_VALUES = new Set(['false', '0', 'no', 'off'])
export const isEnabled = (v: string | undefined): boolean =>
  !ENABLE_DISABLED_VALUES.has((v ?? '').trim().toLowerCase())

/** Opt-IN counterpart to isEnabled — the OPPOSITE default. Returns true
 *  ONLY for an explicit true/1/yes/on (any case); missing, empty, or
 *  anything else is false. Used for ENABLE_SOULSEEK so a pre-Soulseek
 *  .env (no key) stays OFF on upgrade instead of being treated as
 *  enabled by isEnabled's default-on rule.
 *
 *  CRITICAL: the enabled set here MUST match is_optin_enabled in
 *  setup.sh, is_optin_enabled in setup-arr-config.py, and the explicit-
 *  true check in env-schema.ts's superRefine. All four layers must agree
 *  that only true/1/yes/on opts a user IN, or the wizard, the launcher,
 *  the configurator, and the validator will disagree about whether
 *  Soulseek is on. */
export const ENABLE_OPTIN_VALUES = new Set(['true', '1', 'yes', 'on'])
export const isOptInEnabled = (v: string | undefined): boolean =>
  ENABLE_OPTIN_VALUES.has((v ?? '').trim().toLowerCase())

export function renderEnv(v: EnvFormValues): string {
  // Normalize the media-server pick once — drives which server-specific
  // lines (PLEX_CLAIM vs JELLYFIN_API_KEY) carry a value and which
  // request-manager image the stack pulls.
  const mediaServer = (v.MEDIA_SERVER || 'plex').trim().toLowerCase() === 'jellyfin'
    ? 'jellyfin' : 'plex'
  return [
    '# Generated by Mediarr Installer',
    '# Service selection — ENABLE_<svc>=false opts that service out of',
    '# the stack. setup.sh translates these into COMPOSE_PROFILES so',
    '# docker compose only starts what you asked for. prowlarr + flare-',
    '# solverr are always on (cheap; Prowlarr is the indexer manager).',
    line('ENABLE_PLEX',        isEnabled(v.ENABLE_PLEX)        ? 'true' : 'false'),
    line('ENABLE_SONARR',      isEnabled(v.ENABLE_SONARR)      ? 'true' : 'false'),
    line('ENABLE_RADARR',      isEnabled(v.ENABLE_RADARR)      ? 'true' : 'false'),
    line('ENABLE_LIDARR',      isEnabled(v.ENABLE_LIDARR)      ? 'true' : 'false'),
    line('ENABLE_BAZARR',      isEnabled(v.ENABLE_BAZARR)      ? 'true' : 'false'),
    line('ENABLE_QBITTORRENT', isEnabled(v.ENABLE_QBITTORRENT) ? 'true' : 'false'),
    line('ENABLE_SABNZBD',     isEnabled(v.ENABLE_SABNZBD)     ? 'true' : 'false'),
    line('ENABLE_HOMEPAGE',    isEnabled(v.ENABLE_HOMEPAGE)    ? 'true' : 'false'),
    line('ENABLE_RECYCLARR',   isEnabled(v.ENABLE_RECYCLARR)   ? 'true' : 'false'),
    line('ENABLE_UNPACKERR',   isEnabled(v.ENABLE_UNPACKERR)   ? 'true' : 'false'),
    line('ENABLE_FLARESOLVERR', isEnabled(v.ENABLE_FLARESOLVERR) ? 'true' : 'false'),
    '',
    '# TRaSH Guide profile picks — consumed by setup-arr-config.py to',
    '# generate recyclarr.yml. Defaults seed the most common TRaSH',
    '# choices. Power users can hand-edit recyclarr.yml afterwards.',
    line('TRASH_SONARR_PROFILE', v.TRASH_SONARR_PROFILE || 'web-1080p'),
    line('TRASH_RADARR_PROFILE', v.TRASH_RADARR_PROFILE || 'hd-bluray-web'),
    '',
    '# Identity',
    line('PUID', v.PUID),
    line('PGID', v.PGID),
    line('TZ', v.TZ),
    '',
    '# Paths — NAS-family-portable. docker-compose.yml references both.',
    // The '/volume1/*' fallbacks are now ONLY a last-resort: env-schema
    // requires INSTALL_DIR/DATA_ROOT to be a non-empty absolute path, so
    // the Configure footer + go() block the install before an empty value
    // can reach renderEnv. Kept (not removed) so any non-install caller
    // that renders a partially-filled config still emits a syntactically
    // valid .env rather than a bare `INSTALL_DIR=`.
    line('INSTALL_DIR', v.INSTALL_DIR || '/volume1/docker/media'),
    line('DATA_ROOT',   v.DATA_ROOT   || '/volume1/Data'),
    // Only emit the runtime-socket override when it's actually set (Podman).
    // Leaving it out keeps the compose default ${DOCKER_SOCK:-/var/run/docker.sock}
    // for the normal Docker case.
    ...(v.DOCKER_SOCK
      ? [
          '# Container runtime socket (Podman). Exported as DOCKER_HOST by setup.sh.',
          line('DOCKER_SOCK', v.DOCKER_SOCK),
        ]
      : []),
    '',
    '# Network',
    line('LAN_IP', v.LAN_IP),
    '',
    '# Media server — plex (default) or jellyfin. ENABLE_PLEX (above) is',
    '# the on/off master for the media-server group; MEDIA_SERVER picks',
    '# which one runs. setup.sh activates the matching compose profile.',
    line('MEDIA_SERVER', mediaServer),
    // Request-manager image. Jellyseerr (superset fork — Plex + Jellyfin)
    // for Jellyfin; Seerr for Plex so existing installs stay byte-
    // identical. docker-compose.yml reads ${SEERR_IMAGE:-<seerr default>}.
    line('SEERR_IMAGE', mediaServer === 'jellyfin'
      ? 'ghcr.io/fallenbagel/jellyseerr:latest'
      : 'ghcr.io/seerr-team/seerr:latest'),
    '',
    '# Plex — claim token from https://plex.tv/claim (expires in 4 min,',
    '# only needed on first run). Ignored when MEDIA_SERVER=jellyfin.',
    line('PLEX_CLAIM', mediaServer === 'jellyfin' ? '' : v.PLEX_CLAIM),
    '',
    '# Jellyfin — API key (Dashboard → API Keys), pasted after the first-',
    '# run setup at http://<NAS>:8096. Lets the installer wire arr library',
    '# scans + the request manager. Ignored when MEDIA_SERVER=plex.',
    line('JELLYFIN_API_KEY', mediaServer === 'jellyfin' ? v.JELLYFIN_API_KEY : ''),
    '',
    '# ARR Web UI Auth',
    line('ARR_USERNAME', v.ARR_USERNAME),
    line('ARR_PASSWORD', v.ARR_PASSWORD),
    '',
    '# ARR API keys (auto-discovered after first boot — leave blank)',
    'SONARR_API_KEY=',
    'RADARR_API_KEY=',
    'LIDARR_API_KEY=',
    'PROWLARR_API_KEY=',
    'SABNZBD_API_KEY=',
    'BAZARR_API_KEY=',
    'SEERR_API_KEY=',
    '',
    '# qBittorrent WebUI',
    line('QBITTORRENT_USER', v.QBITTORRENT_USER),
    line('QBITTORRENT_PASS', v.QBITTORRENT_PASS),
    '',
    '# Soulseek (slskd via VPN + soularr → Lidarr). OPT-IN; off by default.',
    '# A missing ENABLE_SOULSEEK key counts as OFF (unlike every other',
    '# ENABLE_* above) — emitted via isOptInEnabled so existing pre-Soulseek',
    '# installs never silently gain Soulseek on upgrade. Requires Lidarr.',
    line('ENABLE_SOULSEEK', isOptInEnabled(v.ENABLE_SOULSEEK) ? 'true' : 'false'),
    line('SLSKD_USER', v.SLSKD_USER),
    line('SLSKD_PASS', v.SLSKD_PASS),
    line('SLSKD_API_KEY', v.SLSKD_API_KEY),
    line('SOULARR_INTERVAL', v.SOULARR_INTERVAL || '300'),
    '',
    '# Playlist Sync (SiriusXM → Plex). OPT-IN; off by default.',
    '# A missing ENABLE_PLAYLIST_SYNC key counts as OFF (like ENABLE_SOULSEEK)',
    '# — emitted via isOptInEnabled. Mirrors SiriusXM playlists into Plex/Jellyfin;',
    '# downloads Soulseek-first (its own 2nd account) with a yt-dlp fallback.',
    line('ENABLE_PLAYLIST_SYNC', isOptInEnabled(v.ENABLE_PLAYLIST_SYNC) ? 'true' : 'false'),
    line('PLAYLIST_SLSK_USER', v.PLAYLIST_SLSK_USER),
    line('PLAYLIST_SLSK_PASS', v.PLAYLIST_SLSK_PASS),
    line('SIRIUSXM_CHANNELS', v.SIRIUSXM_CHANNELS),
    line('PLAYLIST_SYNC_CRON', v.PLAYLIST_SYNC_CRON || '0 4 * * *'),
    line('PLAYLIST_PREF_FORMAT', v.PLAYLIST_PREF_FORMAT || 'flac'),
    line('PLAYLIST_RUN_ON_START', v.PLAYLIST_RUN_ON_START || 'true'),
    line('PLAYLIST_SXM_DAYS', v.PLAYLIST_SXM_DAYS),
    line('PLAYLIST_SXM_MIN_PLAYS', v.PLAYLIST_SXM_MIN_PLAYS),
    line('PLAYLIST_MONTHLY_ARCHIVE', v.PLAYLIST_MONTHLY_ARCHIVE || 'true'),
    '',
    '# Live TV & DVR (Dispatcharr). OPT-IN; off by default. A missing',
    '# ENABLE_DISPATCHARR key counts as OFF (like ENABLE_SOULSEEK) — emitted via',
    '# isOptInEnabled. Web UI + HDHomeRun tuner on ${LAN_IP}:9191; its built-in',
    '# DVR records into Data/Media/Recordings (works without a Plex Pass).',
    line('ENABLE_DISPATCHARR', isOptInEnabled(v.ENABLE_DISPATCHARR) ? 'true' : 'false'),
    line('DISPATCHARR_ADMIN_USER', v.DISPATCHARR_ADMIN_USER || 'admin'),
    line('DISPATCHARR_ADMIN_PASS', v.DISPATCHARR_ADMIN_PASS),
    line('LIVETV_CHANNEL_PACKS', v.LIVETV_CHANNEL_PACKS),
    '',
    '# Storage analysis (LibrARRian). OPT-IN; off by default. A missing',
    '# ENABLE_LIBRARIAN key counts as OFF (like ENABLE_SOULSEEK) — emitted via',
    '# isOptInEnabled. Report on ${LAN_IP}:8890 showing what is eating the',
    '# array, at what quality, and what has never been played.',
    line('ENABLE_LIBRARIAN', isOptInEnabled(v.ENABLE_LIBRARIAN) ? 'true' : 'false'),
    '# Re-grab actions (write mode). ON by default. Note this uses isEnabled,',
    '# NOT isOptInEnabled: only an explicit false/0/no/off turns it off, which',
    '# is exactly what actions_enabled() in librarian.py does. Set it false for',
    '# a read-only page. Deletes additionally refuse unless the arr has a',
    '# Recycle Bin set, and every action is planned and confirmed first.',
    line('LIBRARIAN_ALLOW_ACTIONS', isEnabled(v.LIBRARIAN_ALLOW_ACTIONS) ? 'true' : 'false'),
    line('LIBRARIAN_MAX_BATCH', v.LIBRARIAN_MAX_BATCH || '25'),
    '',
    '# Reading libraries. OPT-IN; off by default. A missing key counts as OFF',
    '# (like ENABLE_SOULSEEK) — both emitted via isOptInEnabled. Komga serves',
    '# Media/Comics + Media/Manga on ${LAN_IP}:49158, Kavita serves Media/Books',
    '# on ${LAN_IP}:49157. Both are readers only: they mount their libraries',
    '# read-only and never download anything. Neither Plex nor Jellyfin can',
    '# serve these formats at all, which is why they are standalone.',
    line('ENABLE_KOMGA', isOptInEnabled(v.ENABLE_KOMGA) ? 'true' : 'false'),
    line('ENABLE_KAVITA', isOptInEnabled(v.ENABLE_KAVITA) ? 'true' : 'false'),
    '',
    '# Reading acquisition. OPT-IN; off by default, emitted via isOptInEnabled.',
    '# Mylar3 (comics) and Shelfmark (ebooks and audiobooks) both search the',
    '# indexers you already configured in Prowlarr and hand transfers to',
    '# SABnzbd/qBittorrent. Shelfmark can also search direct-download sites;',
    '# those ship OFF and the installer leaves them off. LazyLibrarian (authors,',
    '# not recommended) is a Prowlarr Application with its direct providers OFF.',
    line('ENABLE_MYLAR', isOptInEnabled(v.ENABLE_MYLAR) ? 'true' : 'false'),
    line('MYLAR_COMICVINE_KEY', v.MYLAR_COMICVINE_KEY),
    line('ENABLE_LAZYLIBRARIAN', isOptInEnabled(v.ENABLE_LAZYLIBRARIAN) ? 'true' : 'false'),
    line('ENABLE_SHELFMARK', isOptInEnabled(v.ENABLE_SHELFMARK) ? 'true' : 'false'),
    '',
    '# Audiobooks and podcasts. OPT-IN; off by default, via isOptInEnabled.',
    '# A library and player, not a downloader — podcasts are the one thing it',
    '# fetches itself, straight from RSS with no indexer involved.',
    line('ENABLE_AUDIOBOOKSHELF', isOptInEnabled(v.ENABLE_AUDIOBOOKSHELF) ? 'true' : 'false'),
    '',
    '# Audiobook automation (ReadMeABook). OPT-IN; off by default, via',
    '# isOptInEnabled. Set up in its own first-run wizard after install.',
    line('ENABLE_READMEABOOK', isOptInEnabled(v.ENABLE_READMEABOOK) ? 'true' : 'false'),
    '',
    '# Game ROM automation (ROMarr). OPT-IN; off by default, via isOptInEnabled.',
    '# Searches Prowlarr and files ROMs under Media/Games/<platform>.',
    line('ENABLE_ROMARR', isOptInEnabled(v.ENABLE_ROMARR) ? 'true' : 'false'),
    '# ROMarr metadata providers (all optional). IGDB needs both of its keys.',
    line('ROMARR_RAWG_KEY', v.ROMARR_RAWG_KEY),
    line('ROMARR_IGDB_CLIENT_ID', v.ROMARR_IGDB_CLIENT_ID),
    line('ROMARR_IGDB_CLIENT_SECRET', v.ROMARR_IGDB_CLIENT_SECRET),
    line('ROMARR_STEAMGRIDDB_KEY', v.ROMARR_STEAMGRIDDB_KEY),
    '# Game library and player (RomM, plus its MariaDB). OPT-IN; off by default.',
    '# Admin login is ARR_USERNAME/ARR_PASSWORD. DB secrets live in romm/secrets.',
    line('ENABLE_ROMM', isOptInEnabled(v.ENABLE_ROMM) ? 'true' : 'false'),
    '# Game image decompression (Compressatorium). OPT-IN; off by default.',
    '# setup.sh fills in the token and ROMarr\'s URL for it. Leave them blank.',
    line('ENABLE_COMPRESSATORIUM', isOptInEnabled(v.ENABLE_COMPRESSATORIUM) ? 'true' : 'false'),
    line('COMPRESSATORIUM_TOKEN', v.COMPRESSATORIUM_TOKEN),
    line('COMPRESSATORIUM_URL', isOptInEnabled(v.ENABLE_COMPRESSATORIUM) ? 'http://compressatorium:8080' : ''),
    '',
    '# SABnzbd usenet provider (optional)',
    line('USENET_HOST', v.USENET_HOST),
    line('USENET_PORT', v.USENET_PORT || '563'),
    line('USENET_USER', v.USENET_USER),
    line('USENET_PASS', v.USENET_PASS),
    line('USENET_CONNECTIONS', v.USENET_CONNECTIONS || '8'),
    line('USENET_SSL', v.USENET_SSL || '1'),
    line('USENET_NAME', v.USENET_NAME || 'primary'),
    '',
    // VPN block — driven by the provider registry so the env-vars
    // emitted always match what the picked provider's gluetun config
    // actually needs. Avoids two failure modes the previous flat-emit
    // had: stale NORDVPN_PRIVATE_KEY shadowing a freshly-typed
    // WIREGUARD_PRIVATE_KEY, and VPN_TYPE getting persisted from
    // defaults even after picking a Surfshark (openvpn) profile.
    ...renderVpnBlock(v),
    '',
    '# Usenet indexers',
    line('ANIMETOSHO_API_KEY', v.ANIMETOSHO_API_KEY),
    line('NZBGEEK_API_KEY', v.NZBGEEK_API_KEY),
    line('NZBFINDER_API_KEY', v.NZBFINDER_API_KEY),
    line('DRUNKENSLUG_API_KEY', v.DRUNKENSLUG_API_KEY),
    line('NZBPLANET_API_KEY', v.NZBPLANET_API_KEY),
    line('NZBCAT_API_KEY', v.NZBCAT_API_KEY),
    line('DOGNZB_API_KEY', v.DOGNZB_API_KEY),
    line('NINJACZENTRAL_API_KEY', v.NINJACZENTRAL_API_KEY),
    line('TABULARASA_API_KEY', v.TABULARASA_API_KEY),
    line('NZBSU_API_KEY', v.NZBSU_API_KEY),
    '',
    '# Private torrent trackers',
    line('AVISTAZ_USER', v.AVISTAZ_USER),
    line('AVISTAZ_PASS', v.AVISTAZ_PASS),
    line('AVISTAZ_PID',  v.AVISTAZ_PID),
    line('ANIMETORRENTS_PID', v.ANIMETORRENTS_PID),
    line('HHD_API_KEY', v.HHD_API_KEY),
    line('ANIMEBYTES_USER', v.ANIMEBYTES_USER),
    line('ANIMEBYTES_PASS', v.ANIMEBYTES_PASS),
    line('ANIMETORRENTS_USER', v.ANIMETORRENTS_USER),
    line('ANIMETORRENTS_PASS', v.ANIMETORRENTS_PASS),
    line('IPTORRENTS_COOKIE', v.IPTORRENTS_COOKIE),
    line('TORRENTLEECH_RSSKEY', v.TORRENTLEECH_RSSKEY),
    line('HDTORRENTS_USER', v.HDTORRENTS_USER),
    line('HDTORRENTS_PASS', v.HDTORRENTS_PASS),
    line('RUTRACKER_USER', v.RUTRACKER_USER),
    line('RUTRACKER_PASS', v.RUTRACKER_PASS),
    line('BTN_API_KEY', v.BTN_API_KEY),
    line('MYANONAMOUSE_MAM_ID', v.MYANONAMOUSE_MAM_ID),
    line('MTV_API_KEY', v.MTV_API_KEY),
    line('PTP_USER', v.PTP_USER),
    line('PTP_KEY', v.PTP_KEY),
    line('RED_API_KEY', v.RED_API_KEY),
    line('ORPHEUS_API_KEY', v.ORPHEUS_API_KEY),
    '',
    '# Custom user-defined indexers (JSON-blob managed by the wizard editor)',
    line('CUSTOM_INDEXERS_JSON', v.CUSTOM_INDEXERS_JSON),
    '',
    '# Bazarr subtitle providers',
    line('OPENSUBTITLES_USER', v.OPENSUBTITLES_USER),
    line('OPENSUBTITLES_PASS', v.OPENSUBTITLES_PASS),
    line('OPENSUBTITLESCOM_USER', v.OPENSUBTITLESCOM_USER),
    line('OPENSUBTITLESCOM_PASS', v.OPENSUBTITLESCOM_PASS),
    line('ADDIC7ED_USER', v.ADDIC7ED_USER),
    line('ADDIC7ED_PASS', v.ADDIC7ED_PASS),
    '',
  ].join('\n')
}

// ── Indexer + provider catalogue (drives the toggle-card UI) ────────────────

/** High-level group used by the legacy section headers. The Configure
 *  screen now layers a unified search + chip-filter view over the whole
 *  catalogue, but downstream consumers (setup-indexers.py mapping,
 *  legacy renderers) still key off these category strings. */
export type IndexerCat =
  | 'usenet-free'           // no signup OR free signup
  | 'usenet-paid'           // paid account / invite-only
  | 'tracker-public'        // anyone can grab feeds; no account
  | 'tracker-private'       // paid / invite-only private tracker
  | 'subtitles'             // Bazarr subtitle provider — neither usenet nor torrent

/** Tag taxonomy for the search/filter UI. An indexer can carry
 *  multiple tags — e.g. AnimeBytes is both 'anime' and 'tracker-private'.
 *  Filter chips on the Configure screen offer one selection per
 *  semantic axis (content / cost / signup); a card is shown when it
 *  matches EVERY active filter (AND across axes, OR within an axis
 *  when we add multi-pick later). */
export type IndexerTag =
  // Content
  | 'general'   // catchall — TV + movies + everything
  | 'tv'        // TV-focused
  | 'movies'    // movie-focused
  | 'anime'     // anime / animation
  | 'kdrama'    // Korean drama specifically
  | 'asian'     // Korean / Chinese / Japanese live action (broader)
  | 'music'     // FLAC / lossless audio focus
  | 'books'     // ebooks / audiobooks
  | 'subtitles' // Bazarr subtitle provider (not a media indexer)
  // Kind
  | 'usenet'
  | 'torrent'
  // Cost
  | 'free'
  | 'paid'
  // Signup gating
  | 'no-signup'      // public, anyone
  | 'free-signup'    // free account, anyone can register
  | 'invite-only'    // need an existing member to invite you
  | 'application'    // open application / interview gates entry

/** Free ad-supported (FAST) channel packs Live TV can pre-seed into
 *  Dispatcharr. Single source of truth for the Configure-screen checkboxes and
 *  env-schema's LIVETV_CHANNEL_PACKS token validation; setup-dispatcharr.py
 *  mirrors these ids (its PACKS dict) with the actual playlist/EPG URLs — keep
 *  the id sets in lock-step. Channel counts are approximate (verified
 *  2026-07-13) and shown only as UI hints. */
export const LIVETV_PACKS = [
  { id: 'pluto',         name: 'Pluto TV',        channels: '~425 channels' },
  { id: 'samsungtvplus', name: 'Samsung TV Plus', channels: '~578 channels' },
  { id: 'plextv',        name: 'Plex Live TV',    channels: '~694 channels' },
  { id: 'roku',          name: 'Roku Channel',    channels: '~353 channels' },
  { id: 'tubi',          name: 'Tubi',            channels: '~180 channels' },
] as const

export interface IndexerDef {
  /** Form key */
  id: keyof EnvFormValues
  /** Display name */
  name: string
  /** Where to register / get an API key — opens externally */
  href?: string
  /** Brief one-liner */
  note?: string
  /** Auth fields the indexer needs */
  fields: { key: keyof EnvFormValues; label: string; password?: boolean }[]
  category: IndexerCat
  /** Filter tags consumed by the Configure-screen search UI. Older
   *  entries auto-derive content tags from `category` when this is
   *  omitted; new entries should always set this explicitly so the
   *  filter chips have meaningful options. */
  tags?: IndexerTag[]
}

/** Build the effective tag set for an indexer — explicit `tags` PLUS
 *  derived ones from `category` so legacy entries still filter
 *  sensibly. Helper so the UI doesn't have to redo this logic per
 *  render, and so setup-indexers.py-side TS code (if we add it
 *  someday) shares the same derivation rule. */
export function indexerTags(def: IndexerDef): IndexerTag[] {
  const tags = new Set<IndexerTag>(def.tags ?? [])
  // Derive from category — never override explicit tags.
  if (def.category === 'usenet-free') {
    tags.add('usenet')
    tags.add('free')
  } else if (def.category === 'usenet-paid') {
    tags.add('usenet')
    if (!tags.has('free')) tags.add('paid')
  } else if (def.category === 'tracker-public') {
    tags.add('torrent')
    tags.add('free')
    if (!tags.has('free-signup')) tags.add('no-signup')
  } else if (def.category === 'tracker-private') {
    tags.add('torrent')
    if (!tags.has('free')) tags.add('paid')
  } else if (def.category === 'subtitles') {
    // WHY: Bazarr subtitle providers used to reuse 'usenet-free', which made
    // indexerTags() derive a 'usenet' tag — the card then showed a misleading
    // "usenet" pill on a subtitle source. Their own category derives only the
    // accurate 'subtitles' kind + 'free' (every shipped provider is a free
    // account); no usenet/torrent, so the bogus pill is gone.
    tags.add('subtitles')
    if (!tags.has('paid')) tags.add('free')
  }
  return Array.from(tags)
}

export const USENET_INDEXERS: IndexerDef[] = [
  // ── Free / no-signup public usenet ────────────────────────────
  // NZBKing + Binsearch removed in v0.3.29 — both consistently failed
  // Prowlarr's reachability probe (NZBKing went read-only late 2024;
  // Binsearch's bundled URL drift across mirrors had no stable pin).
  // Their *_NO_KEY env-key types stay in EnvFormValues for back-compat
  // with .env files written by older installer versions — the schema
  // ignores them on read.
  {
    id: 'ANIMETOSHO_API_KEY', name: 'AnimeTosho',
    href: 'https://animetosho.org',
    note: 'Best free anime indexer. Added automatically; key only raises rate limits.',
    fields: [{ key: 'ANIMETOSHO_API_KEY', label: 'API key (optional)' }],
    category: 'usenet-free',
    tags: ['anime', 'no-signup'],
  },
  // ── Paid usenet — well-established indexers ───────────────────
  // WHY: these all note "Paid account" — tag them 'paid' (cost axis), not
  // 'free-signup', so the cost filter classifies them correctly. (Before,
  // the explicit 'free-signup' both contradicted the note and surfaced them
  // under the "Free signup" signup chip.) There's no "paid signup" tag in the
  // taxonomy, so the signup axis is left unset for them — accurate.
  {
    id: 'NZBGEEK_API_KEY', name: 'NZBGeek',
    href: 'https://nzbgeek.info', note: 'Paid account. Excellent retention + categorisation.',
    fields: [{ key: 'NZBGEEK_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'paid'],
  },
  {
    id: 'NZBFINDER_API_KEY', name: 'NZBFinder',
    href: 'https://nzbfinder.ws', note: 'Paid account. Strong general coverage.',
    fields: [{ key: 'NZBFINDER_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'music', 'paid'],
  },
  {
    id: 'NZBPLANET_API_KEY', name: 'NZBPlanet',
    href: 'https://nzbplanet.net', note: 'Paid account.',
    fields: [{ key: 'NZBPLANET_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'paid'],
  },
  {
    id: 'DRUNKENSLUG_API_KEY', name: 'DrunkenSlug',
    href: 'https://drunkenslug.com', note: 'Invite-only.',
    fields: [{ key: 'DRUNKENSLUG_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'invite-only'],
  },
  {
    id: 'DOGNZB_API_KEY', name: 'DogNZB',
    href: 'https://dognzb.cr', note: 'Invite-only.',
    fields: [{ key: 'DOGNZB_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'invite-only'],
  },
  {
    id: 'NINJACZENTRAL_API_KEY', name: 'NinjaCentral',
    href: 'https://ninjacentral.co.za',
    note: 'Paid account.',
    fields: [{ key: 'NINJACZENTRAL_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'paid'],
  },
  {
    id: 'TABULARASA_API_KEY', name: 'Tabula Rasa',
    href: 'https://tabula-rasa.pw',
    note: 'Paid account.',
    fields: [{ key: 'TABULARASA_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'paid'],
  },
  {
    id: 'NZBSU_API_KEY', name: 'NZB.life (was NZB.su)',
    href: 'https://nzb.su',
    note: 'Paid account. General-purpose, long-running indexer.',
    fields: [{ key: 'NZBSU_API_KEY', label: 'API key' }],
    category: 'usenet-paid',
    tags: ['general', 'music', 'paid'],
  },
]

/** Public torrent trackers — no account needed. Each is added with
 *  no auth fields; setup-indexers.py just registers them by name. */
export const PUBLIC_TRACKERS: IndexerDef[] = [
  // ── Anime / Asian focused public ──────────────────────────────
  {
    id: 'NYAA_NO_KEY', name: 'Nyaa',
    href: 'https://nyaa.si',
    note: 'The anime torrent index — fansubs, manga, music. Free, public, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['anime', 'no-signup'],
  },
  {
    id: 'SUBSPLEASE_NO_KEY', name: 'SubsPlease',
    href: 'https://subsplease.org',
    note: 'Weekly anime fansubs (HorribleSubs successor). RSS-based, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['anime', 'no-signup'],
  },
  {
    id: 'ANIDEX_NO_KEY', name: 'AniDex',
    href: 'https://anidex.info',
    note: 'Anime / manga / Asian video. Free, public, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['anime', 'no-signup'],
  },
  {
    id: 'TOKYOTOSHO_NO_KEY', name: 'Tokyo Toshokan',
    href: 'https://www.tokyotosho.info',
    note: 'Long-running anime + Japanese torrent index. Free, public, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['anime', 'asian', 'no-signup'],
  },
  // ── General public ────────────────────────────────────────────
  {
    id: 'X1337_NO_KEY', name: '1337x',
    href: 'https://1337x.to',
    note: 'General-purpose public tracker — movies, TV, software. No account.',
    fields: [],
    category: 'tracker-public',
    tags: ['general', 'no-signup'],
  },
  {
    id: 'THEPIRATEBAY_NO_KEY', name: 'The Pirate Bay',
    href: 'https://thepiratebay.org',
    note: 'The original public tracker. Catch-all coverage, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['general', 'no-signup'],
  },
  {
    id: 'EZTV_NO_KEY', name: 'EZTV',
    href: 'https://eztvx.to',
    note: 'TV-shows-only public tracker. RSS-based, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['tv', 'no-signup'],
  },
  {
    id: 'EBOOKBAY_NO_KEY', name: 'EBookBay',
    href: 'https://ebookbay.li',
    note: 'Ebooks, audiobooks and comics. No account. Feeds Shelfmark, ReadMeABook and Mylar3.',
    fields: [],
    category: 'tracker-public',
    tags: ['books', 'no-signup'],
  },
  // ── Specialty public ──────────────────────────────────────────
  {
    id: 'YTS_NO_KEY', name: 'YTS (movies)',
    href: 'https://yts.mx',
    note: 'Small-size movie torrents (mostly x265/HEVC). Free, public, no account.',
    fields: [],
    category: 'tracker-public',
    tags: ['movies', 'no-signup'],
  },
]

export const PRIVATE_TRACKERS: IndexerDef[] = [
  // ── Asian / K-drama focused ───────────────────────────────────
  {
    id: 'AVISTAZ_USER', name: 'AvistaZ', href: 'https://avistaz.to',
    note: 'Korean / Chinese / Japanese live action. Passkey (PID) is on your AvistaZ Profile page.',
    fields: [
      { key: 'AVISTAZ_USER', label: 'Username' },
      { key: 'AVISTAZ_PASS', label: 'Password', password: true },
      { key: 'AVISTAZ_PID',  label: 'PID / Passkey' },
    ],
    category: 'tracker-private',
    tags: ['asian', 'kdrama', 'movies', 'tv', 'application'],
  },
  {
    id: 'HHD_API_KEY', name: 'HomieHelpDesk', href: 'https://homiehelpdesk.net',
    note: 'Korean movies / dramas.',
    fields: [{ key: 'HHD_API_KEY', label: 'API key' }],
    category: 'tracker-private',
    tags: ['kdrama', 'asian', 'movies', 'tv', 'free-signup'],
  },
  // ── Anime ─────────────────────────────────────────────────────
  {
    id: 'ANIMEBYTES_USER', name: 'AnimeBytes', href: 'https://animebytes.tv',
    note: 'Highest-quality anime tracker (invite-only).',
    fields: [
      { key: 'ANIMEBYTES_USER', label: 'Username' },
      { key: 'ANIMEBYTES_PASS', label: 'Password', password: true },
    ],
    category: 'tracker-private',
    tags: ['anime', 'invite-only'],
  },
  {
    id: 'ANIMETORRENTS_USER', name: 'AnimeZ (was AnimeTorrents)', href: 'https://animez.to',
    note: 'Anime (application-based).',
    fields: [
      { key: 'ANIMETORRENTS_USER', label: 'Username' },
      { key: 'ANIMETORRENTS_PASS', label: 'Password', password: true }, { key: 'ANIMETORRENTS_PID', label: 'PID / Passkey' }],
    category: 'tracker-private',
    tags: ['anime', 'application'],
  },
  // ── General private ───────────────────────────────────────────
  {
    id: 'IPTORRENTS_COOKIE', name: 'IPTorrents', href: 'https://iptorrents.com',
    note: 'General-purpose private tracker. Cookie-only auth: log in to IPT in your browser, open DevTools → Application → Cookies → iptorrents.com, copy the entire cookie string (uid=...; pass=...; etc).',
    fields: [
      { key: 'IPTORRENTS_COOKIE', label: 'Browser cookie string' },
    ],
    category: 'tracker-private',
    tags: ['general', 'paid'],
  },
  {
    id: 'TORRENTLEECH_RSSKEY', name: 'TorrentLeech', href: 'https://www.torrentleech.org',
    note: 'General-purpose private tracker. RSS key from your Profile → RSS feed page.',
    fields: [
      { key: 'TORRENTLEECH_RSSKEY', label: 'RSS feed key' },
    ],
    category: 'tracker-private',
    tags: ['general', 'paid'],
  },
  {
    id: 'HDTORRENTS_USER', name: 'HD-Torrents', href: 'https://hdts.ru',
    note: 'High-definition movies + TV, private tracker.',
    fields: [
      { key: 'HDTORRENTS_USER', label: 'Username' },
      { key: 'HDTORRENTS_PASS', label: 'Password', password: true },
    ],
    category: 'tracker-private',
    tags: ['movies', 'tv', 'application'],
  },
  // ── General-purpose, music-strong ─────────────────────────────
  {
    id: 'RUTRACKER_USER', name: 'RuTracker.org', href: 'https://rutracker.org',
    note: 'Huge Russian general tracker with deep music / discography coverage. Free account (the signup form is in Russian). CloudFlare-gated, so it needs FlareSolverr — which the installer disables on arm64 NAS hardware, where RuTracker will not work.',
    fields: [
      { key: 'RUTRACKER_USER', label: 'Username' },
      { key: 'RUTRACKER_PASS', label: 'Password', password: true },
    ],
    category: 'tracker-private',
    // 'free' is load-bearing: it suppresses the 'paid' tag indexerTags()
    // otherwise derives for every 'tracker-private' def, so RuTracker is
    // correctly classed free. Don't drop it in a tidy-up.
    tags: ['music', 'general', 'free', 'free-signup'],
  },
  // ── TV focused ────────────────────────────────────────────────
  {
    id: 'BTN_API_KEY', name: 'BroadcasTheNet (BTN)', href: 'https://broadcasthe.net',
    note: 'The premier TV-only private tracker. Invite-only; API key from Profile → Edit → Authentication keys.',
    fields: [{ key: 'BTN_API_KEY', label: 'API key' }],
    category: 'tracker-private',
    tags: ['tv', 'invite-only'],
  },
  {
    id: 'MYANONAMOUSE_MAM_ID', name: 'MyAnonamouse (books, audiobooks, comics)',
    href: 'https://www.myanonamouse.net',
    note: 'The one private tracker that covers all three reading services. Auth is a session ID, not a password: Preferences → Security → mam_id. Invite-only with an interview.',
    fields: [{ key: 'MYANONAMOUSE_MAM_ID', label: 'mam_id session' }],
    category: 'tracker-private',
    tags: ['books', 'torrent', 'application'],
  },
  {
    id: 'MTV_API_KEY', name: 'MoreThanTV (MTV)', href: 'https://www.morethantv.me',
    note: 'TV-focused private tracker. Open signups sometimes; API key from Settings → Access.',
    fields: [{ key: 'MTV_API_KEY', label: 'API key' }],
    category: 'tracker-private',
    tags: ['tv', 'invite-only'],
  },
  // ── Movie focused ─────────────────────────────────────────────
  {
    id: 'PTP_USER', name: 'PassThePopcorn (PTP)', href: 'https://passthepopcorn.me',
    note: 'The premier movies-only private tracker. Invite/interview-only; pass key is on Profile → Security.',
    fields: [
      { key: 'PTP_USER', label: 'Username' },
      { key: 'PTP_KEY', label: 'Passkey' },
    ],
    category: 'tracker-private',
    tags: ['movies', 'application'],
  },
  // ── Music focused ─────────────────────────────────────────────
  {
    id: 'RED_API_KEY', name: 'Redacted (RED)', href: 'https://redacted.sh',
    note: 'High-quality music private tracker. Invite/interview-only; API key from Profile → Access settings.',
    fields: [{ key: 'RED_API_KEY', label: 'API key' }],
    category: 'tracker-private',
    tags: ['music', 'application'],
  },
  {
    id: 'ORPHEUS_API_KEY', name: 'Orpheus Network (OPS)', href: 'https://orpheus.network',
    note: 'Music private tracker (What.CD-style). Invite-only; API key from User → Settings → Access.',
    fields: [{ key: 'ORPHEUS_API_KEY', label: 'API key' }],
    category: 'tracker-private',
    tags: ['music', 'invite-only'],
  },
]

// Bazarr subtitle providers. WHY category 'subtitles' (not 'usenet-free'):
// they're subtitle sources, not usenet indexers — the old 'usenet-free'
// category made indexerTags() derive a 'usenet' tag, so every card showed a
// misleading "usenet" pill. 'subtitles' derives the accurate kind + 'free'.
export const BAZARR_PROVIDERS: IndexerDef[] = [
  {
    id: 'OPENSUBTITLESCOM_USER', name: 'OpenSubtitles.com',
    href: 'https://www.opensubtitles.com', note: 'Free account; larger DB.',
    fields: [
      { key: 'OPENSUBTITLESCOM_USER', label: 'Username' },
      { key: 'OPENSUBTITLESCOM_PASS', label: 'Password', password: true },
    ],
    category: 'subtitles',
  },
]
