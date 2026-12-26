#!/usr/bin/env bash
# Read-only upstream checks on a GitHub runner. No release orchestration or signing.
set -euo pipefail

status=0
check() {
  echo "::group::$*"
  if ! "$@"; then
    echo "::warning::Advisory command failed: $1 $2"
    status=1
  fi
  echo '::endgroup::'
}

case "$SUITE" in
  server)
    cd apps/server
    vp test run --shard "$SHARD"
    ;;
  web)
    vp run --filter @t3tools/web test --shard "$SHARD"
    ;;
  packages)
    filters=(--filter '!t3' --filter '!@t3tools/monorepo' --filter '!@t3tools/web')
    if [[ -n "$TEST_PACKAGES" ]]; then
      read -ra packages <<< "$TEST_PACKAGES"
      filters=()
      for pkg in "${packages[@]}"; do filters+=("--filter=$pkg"); done
    fi
    check python3 -B .github/scripts/stage-preview-bundle.test.py
    check node --test .github/scripts/*.test.mjs .github/scripts/*.test.cjs
    check vp run --parallel --concurrency-limit 2 "${filters[@]}" test
    if [[ -z "$TEST_PACKAGES" || " $TEST_PACKAGES " == *' @t3tools/client-runtime '* ]]; then
      cd packages/client-runtime
      check vp test run benchmarks/wireEfficiency.test.ts
    fi
    ;;
  desktop)
    vp run build:desktop
    check node apps/desktop/scripts/verify-preload-bundle.mjs
    check node apps/web/scripts/verify-eager-chunks.ts
    check timeout -k 10 5m node apps/server/scripts/cli.ts build-exe
    check timeout -k 10 30 apps/server/dist-exe/t3 --version
    electron=$(node -p "require('./apps/desktop/node_modules/electron')")
    check timeout -k 10 5m xvfb-run -a node scripts/smoke-desktop-app.ts --executable "$electron" \
      --app apps/desktop --artifacts-dir "$RUNNER_TEMP/desktop-launch-check"
    check timeout -k 10 4m node apps/web/scripts/verify-built-boot.ts
    ;;
  rust)
    for crate in resource-monitor kde-snap-shot hyprland-snap-shot; do
      check cargo fmt --manifest-path "native/$crate/Cargo.toml" -- --check
      check cargo test --locked --manifest-path "native/$crate/Cargo.toml"
    done
    ;;
  smoke) node scripts/release-smoke.ts ;;
  mobile-static)
    brew bundle install --file apps/mobile/Brewfile
    vp run lint:mobile
    ;;
  lint)
    for pkg in @t3tools/source-control-github t3 @t3tools/issue-tracker-linear; do
      check vp run --filter "$pkg" generate --check
    done
    check vp run html-render:generate --check
    check vp run i18n:check
    check vp run knip:check
    check vp run check
    ;;
  *) echo "Unknown advisory suite: $SUITE" >&2; exit 2 ;;
esac
exit "$status"
