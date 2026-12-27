#!/bin/sh
# Release steps for the SDLC controller: release.sh backup|deploy|rollback
# Runs in a clean checkout of the approved commit. GitHub main must follow the live site,
# because the daily price job publishes GitHub main.
set -eu
SITE=nihontabi
PROJECT=nihontabi-63523
FIREBASE="npx --yes firebase-tools@15.38.1"
STATE="${NT_STATE:-$HOME/nihontabi-work/sdlc-release}"
ENV_FILE="${NT_ENV:-/var/lib/orca-sdlc/nihontabi-browser-env/env.sh}"

live_version() {
  $FIREBASE hosting:channel:list --site $SITE --project $PROJECT --json | node -e '
    const r = JSON.parse(require("fs").readFileSync(0, "utf8")).result;
    const live = r.channels.find((c) => c.name.endsWith("/channels/live"));
    console.log(live.release.version.name.split("/").pop());'
}

require_current() {
  git fetch -q origin main
  git merge-base --is-ancestor origin/main "$SDLC_COMMIT" || {
    echo "GitHub main has commits that this run does not contain (usually the daily price update). Nothing is released. Pull main and start a new run."
    exit 1
  }
}

case "${1:-}" in
  backup)
    require_current
    mkdir -p "$STATE"
    version=$(live_version)
    [ -n "$version" ]
    echo "$version" > "$STATE/version"
    git rev-parse origin/main > "$STATE/main"
    echo "live version $version, main $(cat "$STATE/main")"
    ;;
  deploy)
    require_current
    # The same checks as nt-check, on the files that are about to be published.
    . "$ENV_FILE"
    repo=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
    ln -s "$repo/node_modules" node_modules
    trap 'rm -f node_modules' EXIT
    node scripts/stamp_data.mjs --check
    python scripts/check_car_plans.py
    node scripts/smoke_test.mjs --quick --hub=tokyo
    node scripts/smoke_test.mjs --quick --hub=okinawa
    rm -f node_modules
    git status --porcelain --untracked-files=no | grep . && { echo "the checks changed tracked files"; exit 1; }
    require_current
    $FIREBASE deploy --only hosting:$SITE --project $PROJECT
    git push origin "$SDLC_COMMIT:refs/heads/main"
    ;;
  rollback)
    version=$(cat "$STATE/version")
    old=$(cat "$STATE/main")
    now=$(live_version)
    [ "$now" = "$version" ] || $FIREBASE hosting:clone "$SITE@$version" "$SITE:live" --project $PROJECT
    git fetch -q origin main
    head=$(git rev-parse origin/main)
    if [ "$head" = "$SDLC_COMMIT" ] && [ "$head" != "$old" ]; then
      undo=$(git commit-tree "$old^{tree}" -p "$head" -m "revert release $(git rev-parse --short "$head") (rollback by SDLC controller)")
      git push origin "$undo:refs/heads/main"
    elif [ "$head" != "$old" ] && git merge-base --is-ancestor "$SDLC_COMMIT" "$head"; then
      echo "The site is rolled back, but GitHub main has newer commits on top of the release. Revert it by hand, or the price job publishes it again."
      exit 1
    fi
    ;;
  *) echo "usage: release.sh backup|deploy|rollback"; exit 2 ;;
esac
