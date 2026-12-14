#!/bin/sh
# Free instrument validation (no agents, no network after install):
#   1. every implementation type-checks and passes its visible tests;
#   2. every implementation passes the hidden baseline fault suites;
#   3. the three implementations behave the same (differential test);
#   4. every reference solution passes the hidden suites of its task.
# Usage: sh harness/validate_fixture.sh        (from scientific_effect/)
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
ARMS="classical typed effect"

for arm in $ARMS; do
  (cd "$ROOT/fixture/$arm" && [ -d node_modules ] || pnpm install --silent)
  (cd "$ROOT/fixture/$arm" && npx tsc --noEmit && npx vitest run >/dev/null 2>&1)
  (cd "$ROOT/hidden" && APP_ROOT="$ROOT/fixture/$arm" npx vitest run baseline >/dev/null 2>&1)
  echo "ok  baseline  $arm"
done

(cd "$ROOT/hidden" && npx vitest run equivalence >/dev/null 2>&1)
echo "ok  equivalence (differential test)"

for patch in "$ROOT"/reference/*.patch; do
  name="$(basename "$patch" .patch)"; task="${name%%_*}"; arm="${name#*_}"
  ws="$WORK/$name"
  mkdir -p "$ws"
  (cd "$ROOT/fixture/$arm" && tar cf - --exclude node_modules . | tar xf - -C "$ws")
  ln -s "$ROOT/fixture/$arm/node_modules" "$ws/node_modules"
  (cd "$ws" && patch -p1 -s -i "$patch" && npx tsc --noEmit && npx vitest run >/dev/null 2>&1)
  suites="$(ls -d "$ROOT"/hidden/tasks/"$task"_* | xargs -n1 basename)"
  (cd "$ROOT/hidden" && APP_ROOT="$ws" npx vitest run "tasks/$suites" baseline/fault.test.ts >/dev/null 2>&1)
  echo "ok  reference $name"
done
echo "all checks passed"
