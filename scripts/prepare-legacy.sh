#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
sha="$(node -p "require('$root/versions.json')['remotion-live']")"
source="${LIVE_REPO_DIR:-$root/../Remotion}"
reference="${LEGACY_WORK_DIR:-$root/output/remotion-reference}"
if [ ! -d "$reference/.git" ]; then
  if [ -d "$source/.git" ]; then
    [ "$(git -C "$source" rev-parse HEAD)" = "$sha" ] || { echo "Reference must be at $sha" >&2; exit 1; }
  else
    source="https://github.com/Winplaybox/Remotion.git"
  fi
  git -c init.defaultBranch=reference init -q "$reference"
  git -C "$reference" fetch -q --depth=1 "$source" "$sha"
  git -C "$reference" switch -q --detach "$sha"
fi
[ "$(git -C "$reference" rev-parse HEAD)" = "$sha" ] || { echo "Reference worktree must be at $sha" >&2; exit 1; }
if [ ! -d "$reference/node_modules" ]; then
  (cd "$reference" && npm ci --no-audit --no-fund >&2)
fi
printf '%s\n' "$reference"
