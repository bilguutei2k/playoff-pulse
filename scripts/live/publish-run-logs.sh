#!/usr/bin/env bash
# Adds the packed days (scripts/live/save-run-logs.mjs) to each season's GitHub release,
# making the release the first time. .github/workflows/save-run-logs.yml runs it after the
# files are signed. It only ever adds: a file name the release already has is an error, never
# a replacement, so a saved day is not changed.
#
# Usage: scripts/live/publish-run-logs.sh <out folder>
# Needs gh with GH_TOKEN (contents: write) and GITHUB_REPOSITORY. DRY_RUN=1 prints what it
# would add and changes nothing.
set -euo pipefail

out="${1:?usage: publish-run-logs.sh <out folder>}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
notes="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/docs/live/run-logs-release.md"

shopt -s nullglob
for folder in "$out"/*/; do
  season="$(basename "$folder")"
  files=("$folder"548-run-logs-*.tar.gz)
  if [ "${#files[@]}" -eq 0 ]; then continue; fi
  tag="run-logs-$season"
  if [ "${DRY_RUN:-0}" = "1" ]; then
    echo "Dry run: would add ${#files[@]} file(s) to the release $tag:"
    printf '  %s\n' "${files[@]##*/}"
    continue
  fi
  if ! found="$(gh release view "$tag" --repo "$repo" --json tagName --jq .tagName 2>&1)"; then
    case "$found" in
      *"release not found"*)
        # Not marked as the latest release: it is a record, not a version of the site.
        gh release create "$tag" --repo "$repo" --title "Forecast run logs, $season" \
          --notes "$(sed "s/run-logs-2026-27/$tag/g" "$notes")" --latest=false
        ;;
      *)
        echo "Could not read the release $tag: $found" >&2
        exit 1
        ;;
    esac
  fi
  gh release upload "$tag" "${files[@]}" --repo "$repo"
  echo "Added ${#files[@]} file(s) to the release $tag."
done
