#!/usr/bin/env bash
# Linux-only synthetic smoke. This is NOT Cloudflare preview qualification.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
: "${NODE_PATH:?Set NODE_PATH to a directory containing playwright-core and axe-core}"
: "${BROWSER_PATH:?Set BROWSER_PATH to a Chromium executable}"
command -v unshare >/dev/null
command -v ip >/dev/null
[ -f "$here/dist/_worker.js" ] || { echo 'Build the Worker first' >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
# Environment starts empty: no Cloudflare tokens or arbitrary caller settings.
# The namespace has only loopback; no interfaces are attached to the host.
env -i PATH="$PATH" HOME="$tmp" TMPDIR="$tmp" LANG=C.UTF-8 \
  NODE_PATH="$NODE_PATH" BROWSER_PATH="$BROWSER_PATH" LD_LIBRARY_PATH="${LD_LIBRARY_PATH:-}" \
  unshare --user --map-root-user --net sh -c 'ip link set lo up && exec node "$1"' sh "$here/network-isolated-smoke.mjs"
