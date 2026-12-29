#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
core="${VIDEO_CORE_DIR:-$root/../video-core}"
style="${STYLE_KINETIC_EXPLAINER_DIR:-$root/../style-kinetic-explainer}"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

for repo in video-core style-kinetic-explainer; do
  dir="$core"
  [ "$repo" != style-kinetic-explainer ] || dir="$style"
  ref="$(node -p "require('$root/versions.json')['$repo']")"
  [ -f "$dir/package.json" ] || { echo "$repo not found at $dir" >&2; exit 1; }
  [ "$(git -C "$dir" rev-parse HEAD)" = "$ref" ] || { echo "$repo must be checked out at $ref ($dir)" >&2; exit 1; }
  (
    cd "$dir"
    [ -d node_modules ] || npm ci --no-audit --no-fund --silent
    if [ "$repo" = style-kinetic-explainer ]; then
      npm install --no-save --no-audit --no-fund --silent "$out"/winplaybox-video-core-*.tgz
    fi
    npm run build >/dev/null
    npm pack --silent --pack-destination "$out" >/dev/null
  )
done
cd "$root"
npm install --no-save --no-audit --no-fund --silent "$out"/*.tgz
npx video-core-assets public >/dev/null
echo "installed: $(ls "$out" | tr '\n' ' ')"
