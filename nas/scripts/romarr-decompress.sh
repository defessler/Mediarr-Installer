#!/bin/bash
# ── Decompress games through ROMarr ──
#
# This script is the only real way to run ROMarr's batch Decompress. Its Tasks
# page button always sends dry_run=true (ROMarr's own rule, so a mis-click
# can't start hours of work on the whole library), so it only previews. And
# its UI can't pick one game. This script asks ROMarr's API for you.
#
# ROMarr extracts zip/7z/RAR itself and hands CHD, NSZ/XCZ, RVZ, CSO, Z3DS and
# the rest to Compressatorium (ENABLE_COMPRESSATORIUM=true). Every output is
# checked against ROMarr's loaded DATs. Originals are kept unless you pass
# --delete-originals, and even then only ones whose every output matched a
# DAT entry are deleted (ROMarr's own rule, not ours).
#
# Usage:
#   sudo bash romarr-decompress.sh "switch/Super Mario Odyssey"          # dry run
#   sudo bash romarr-decompress.sh --apply "switch/Super Mario Odyssey"
#   sudo bash romarr-decompress.sh --apply switch                        # one platform
#   sudo bash romarr-decompress.sh --apply                               # whole library
#   sudo bash romarr-decompress.sh --apply --delete-originals switch
#
# The folder is either relative to Media/Games, or a full path on the NAS
# under it (/volume1/Data/Media/Games/switch/...). Anything outside
# Media/Games is refused, because ROMarr unpacks every archive it finds and
# --delete-originals would reach a download still seeding. Switch files need
# your own prod.keys in the compressatorium/keys folder of the install
# directory. Add --json for ROMarr's full report.

set -u

APPLY=false
DELETE=false
JSON=false
TARGET=""
for arg in "$@"; do
    case "$arg" in
        --apply)            APPLY=true ;;
        --delete-originals) DELETE=true ;;
        --json)             JSON=true ;;
        -h|--help)          sed -n '2,27p' "$0"; exit 0 ;;
        -*)                 echo "✘ Unknown option: $arg" >&2; exit 2 ;;
        *)                  TARGET="$arg" ;;
    esac
done
if $DELETE && ! $APPLY; then
    echo "  Note: --delete-originals does nothing without --apply. This is a dry run."
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE=""
for candidate in "$SCRIPT_DIR/.env" "$(dirname "$SCRIPT_DIR")/.env"; do
    [ -f "$candidate" ] && { ENV_FILE="$candidate"; break; }
done
DATA_ROOT=""
[ -n "$ENV_FILE" ] && DATA_ROOT="$(grep -m1 '^DATA_ROOT=' "$ENV_FILE" | cut -d'=' -f2- | tr -d '\r"' | xargs)"
DATA_ROOT="${DATA_ROOT%/}"

# Map the folder to the path ROMarr's container sees (/data = DATA_ROOT).
# The real containment check runs inside the container, on the resolved path,
# so a ../ or a symlink can't step out of Media/Games.
case "$TARGET" in
    "") INNER="/data/Media/Games" ;;
    /data/*) INNER="$TARGET" ;;
    /*)
        if [ -z "$DATA_ROOT" ] || [ "${TARGET#"$DATA_ROOT"/}" = "$TARGET" ]; then
            echo "✘ $TARGET isn't under DATA_ROOT (${DATA_ROOT:-not found in .env})." >&2
            exit 2
        fi
        INNER="/data/${TARGET#"$DATA_ROOT"/}"
        ;;
    *) INNER="/data/Media/Games/${TARGET#/}" ;;
esac
INNER="${INNER%/}"

RT="docker"
command -v docker >/dev/null 2>&1 || RT="podman"
if ! $RT ps --format '{{.Names}}' 2>/dev/null | grep -qx romarr; then
    echo "✘ The romarr container isn't running." >&2
    exit 1
fi

echo "  Folder (as ROMarr sees it): $INNER"
$APPLY && echo "  Mode: APPLY$($DELETE && echo ', delete verified originals')" || echo "  Mode: dry run (nothing changes)"
echo ""

$RT exec -i -e TARGET="$INNER" -e APPLY="$APPLY" -e DELETE="$DELETE" -e JSON="$JSON" romarr python3 - <<'EOF'
import json, os, sys, urllib.request, urllib.error
LIB = '/data/Media/Games'
target = os.path.realpath(os.environ['TARGET'])
if target != LIB and not target.startswith(LIB + '/'):
    sys.exit('✘ Only folders under Media/Games can be decompressed, not %s' % target)
if not os.path.isdir(target):
    sys.exit('✘ ROMarr can\'t see that folder: %s' % target)
key = json.load(open('/config/romarr.json'))['settings']['_api_key']
apply_ = os.environ['APPLY'] == 'true'
body = {'name': 'Decompress', 'directory': target, 'dry_run': not apply_,
        'delete_originals': apply_ and os.environ['DELETE'] == 'true'}
req = urllib.request.Request('http://localhost:6868/api/v1/command', data=json.dumps(body).encode(),
      headers={'X-Api-Key': key, 'Content-Type': 'application/json'}, method='POST')
try:
    # A real run waits for every Compressatorium job, so give it hours.
    with urllib.request.urlopen(req, timeout=6 * 3600) as r:
        report = json.load(r)
except urllib.error.HTTPError as e:
    sys.exit('✘ ROMarr answered HTTP %s: %s' % (e.code, e.read()[:300].decode('utf-8', 'replace')))
except Exception as e:
    sys.exit('✘ Couldn\'t reach ROMarr: %r' % e)
if os.environ['JSON'] == 'true':
    print(json.dumps(report, indent=2))
    sys.exit(0)
items = report.get('items') or []
if 'scanned' not in report and report.get('error'):
    sys.exit('✘ ' + str(report['error']))
for it in items:
    line = '  %-10s %s' % (it.get('status') or '?', it.get('source') or '')
    detail = it.get('error') or it.get('plan_note') or ''
    print(line + ('  (%s)' % detail if detail else ''))
if items:
    print('')
keys = ('scanned', 'submitted', 'extracted_locally', 'decompressed', 'verified',
        'failed', 'kept', 'deleted', 'skipped')
print('  ' + ', '.join('%s %s' % (k.replace('_', ' '), report.get(k, 0)) for k in keys))
if report.get('error'):
    # ROMarr still does the zip/7z/RAR half with no Compressatorium, so
    # this is a warning about the rest, not a failed run.
    print('  ⚠ ' + str(report['error']))
    sys.exit(1)
sys.exit(1 if report.get('failed') else 0)
EOF
