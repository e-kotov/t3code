# Fork releases

For installation, signing and platform testing limits, see [Install T3 Code EK](../user/fork-install.md).

This fork publishes core installers from `.github/workflows/release-fork.yml` and signed
Mac installers from `.github/workflows/release-fork-mac.yml` in independent Actions runs using
GitHub-hosted runners. No upstream Blacksmith, Expo/EAS, Cloudflare or npm
publishing account is required.

## Artifacts

- Mac Apple Silicon only (no Intel builds): DMG and ZIP. Builds are signed with Egor's
  Apple Development certificate (personal team `2MC7X68AVT`) and are not notarized;
  macOS may require approval in Privacy & Security on first launch.
- Android: standalone signed ARM64 APK (`-arm64.apk`), package `pro.ekotov.t3code`,
  labelled T3 Code EK. Targets ARM64 phones including Galaxy S23+; x86 emulators
  and 32-bit phones are excluded. Only ARM64 native code is compiled.
  It installs alongside upstream. Pair the fork app with your existing server;
  upstream app data is not automatically transferred. Expo OTA updates are disabled.
- Linux x64: `t3-VERSION-linux-x64.tar.gz`, including the executable, native
  dependencies, resource monitor and web client; suitable for the GWDG workstation.
- Native Termux ARM64: `t3-VERSION-termux-arm64.tar.gz` and its `.sha256` file.
  Contains server/web JavaScript, locked npm dependencies and patches; the Termux
  dotfiles updater installs Android dependencies and compiles the PTY on the phone.
- `SHA256SUMS` for the core assets (Android, Linux, Termux); `SHA256SUMS-mac` for the two signed Mac installers when available. Older releases use one `SHA256SUMS` for all assets.

Set `T3CODE_ENVIRONMENT_LABEL` in a server's environment to give it a fixed name, for
example `GWDG` for a server whose Slurm job lands on different nodes. Without it the
server is named after its host. Clients rename a saved environment to the name its server
reports on every connect, so a name typed into a client does not stick.

Use the existing SSH or private Tailscale endpoint in Add Environment. These builds
have no upstream cloud account/relay configuration. Desktop native update checking
is disabled; use the Homebrew tap below.
Product analytics and agent feedback are always off, including in local development;
`T3CODE_TELEMETRY_ENABLED=true` does not turn them on. For an older installed build, set
`T3CODE_TELEMETRY_ENABLED=false` and restart it.

## Installing on a Mac with Homebrew

Install and upgrade the Mac app from the `e-kotov/tap` cask:

```sh
brew install --cask e-kotov/tap/t3-code-ek
brew upgrade --cask t3-code-ek
```

The cask pins each DMG's SHA-256, verifies and preserves `T3 Code EK.app`'s Apple
Development signature, and clears its quarantine flag. This is not Apple notarization. When
replacing upstream's `t3-code` cask, uninstall it without `--zap` so T3 data is
retained, and remove it from any managed Homebrew package list.

## Updating the server/CLI

`t3 update` checks `e-kotov/t3code` and defaults to the `ek` channel, which
selects the highest published `vX.Y.Z-ek.N` prerelease. Drafts and upstream
nightly/preview tags are excluded. Downloads and `SHA256SUMS` come from the same
fork release. `--version X.Y.Z-ek.N` pins a release; `T3CODE_RELEASE_BASE_URL`
can still override the download origin for a mirror.

On the phone, apply Egor's Termux dotfiles, then use `t3-termux update` instead.
It selects the newest published EK release with a Termux asset, verifies its checksum,
prepares the runtime, and restarts a running server with the same state and pairing.
`t3-termux update --check` only checks availability; a positional version pins the update.
The Android APK is a separate client update. Full phone installation verification is
performed on the device, not by the Linux packaging job.

To add a Termux asset to a release made before this packaging was introduced, dispatch
**Publish Termux server from existing build** (`release-termux.yml`) with its successful
fork-release `run_id` and version. It checks the tag against the source run, uses that
run's `js-bundle` plus matching source lockfile/patches, and uploads the archive and
separate checksum without replacing existing assets. The source artifact must still
be available (normally three days). Future full releases include Termux automatically.

## Nightly prereleases

`nightly-fork.yml` schedules a release at 18:47 UTC each day (19:47 in Berlin in winter,
20:47 in summer), targeting core publication before 07:00 Berlin time the following morning.
GitHub may delay scheduled starts; this is a target, not a guaranteed completion time.
The release uses the exact candidate checked when the run starts. It skips a commit that already
has a published EK release. If that exact commit has a new-style core release but no Mac assets, the next nightly dispatches only a Mac repair, without allocating a tag or rebuilding the core platforms. A partial Mac upload must be resumed from its original signed artifact. For a changed candidate it runs the eight package typechecks,
selected fork/upstream regression tests and edit-budget gate, then creates an annotated tag
and dispatches `release-fork.yml`. After verifying the published core, that run explicitly dispatches
`release-fork-mac.yml` for the same version, commit and verified core manifest digest. The independent Mac run may finish later
if macOS runner capacity is limited. Mac build, signing and upload failures do not change the
core run's conclusion. A failed Mac handoff step reports a dispatch error, not a core build error.

Nightlies retain `vX.Y.Z-ek.N` tags and GitHub's prerelease flag. `X.Y.Z` comes from the newest
upstream nightly incorporated into the candidate. `N` is UTC `YYYYMMDD` followed by a
four-digit daily counter (`0001`–`9999`), for example `202610260001`. The allocator reserves
all existing tags, including failed builds, and refuses counter exhaustion or clock rollback.
GitHub alphabetically sorts prerelease suffixes within a date bucket; the fixed-width number
avoids the old `ek.9`/`ek.10` reversal. It remains one numeric SemVer identifier, so existing
Homebrew, CLI, Android APK and Termux updaters accept it without migration. Existing tags and
download URLs stay unchanged. The release title identifies the nightly date.

Every platform builds the exact checked commit, even if main advances while the release is
queued. Publication requires that commit to belong to main and match the existing tag.
Android, Linux and Termux must all pass their own build and verification steps before the
core release is published. Mac runner availability does not gate it. The signed Mac DMG
and ZIP are added to the same prerelease, with a separate checksum manifest published last.
The cask advances only once the Mac attachment and both asset digests are verified.
Installation remains manual.

To run the nightly path now, use
`gh workflow run nightly-fork.yml --ref main -f publish=true`.
Omit `publish` for a dry run: it plans and validates a changed candidate without tagging or
building installers. An already released candidate skips validation too.

## Release

Allocate the next version on the head of `main`, then push its annotated tag and dispatch
**Fork release** on `main` with `publish` selected. The planner skips an already released
commit; do not create another tag for it.

```sh
git fetch --tags origin
git fetch --tags upstream
version="$(python3 scripts/fork-nightly-release.py | python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])')"
git tag -a "v$version" -m "T3 Code EK $version"
git push origin "v$version"
gh workflow run release-fork.yml --ref main -f version="$version" -f publish=true
```

Pushing the tag does not start a build. Releases run on `main` because Actions
caches saved under a tag are invisible to the next tag, so tag-triggered runs
rebuilt Android from a cold Gradle cache every time; runs on `main` save caches
that the next release reads. Without `publish` a run only uploads Actions
artifacts (a test build; it needs no tag). Publication requires the version tag
to point at the build commit, which avoids relying on the Actions token to
create a release tag at a commit that changes workflow files. The optional `commit` input pins a full main commit SHA; when omitted, the dispatch commit is
built. Missing or mismatched tags fail before compilation. The core release and Mac attachments have independent workflow runs and build gates.
A core dry run never dispatches Mac. Both publication workflows serialize on the same version lock. Use a new version for a new release, not to repair the missing Mac
part of an existing release.

`X.Y.Z` is the version of upstream's newest `vX.Y.Z-nightly.*` tag merged into
`main`; allocate `N` with the date-counter planner above. Never reuse a tag, including one
whose build failed, or return to the legacy short counter.

After publication, the `homebrew_tap` job points `e-kotov/tap`'s `t3-code-ek`
cask at the new release after Mac attachment, taking the Apple Silicon DMG checksum from
the verified `SHA256SUMS-mac`. It
only moves the cask forward, never to an older version, and never installs
anything. It pushes with the `HOMEBREW_TAP_DEPLOY_KEY` secret, the private half
of a write deploy key on `e-kotov/homebrew-tap`; without that secret the job
warns and skips. To rotate it, add a new deploy key, replace the secret, then
delete the old key.

If publication fails after installers were collected, dispatch **Publish existing
fork installers** with the original run ID and version. It verifies the tag's
commit against the build receipt, downloads `release-core-installers` (or the legacy
`release-installers`), checks every SHA-256, and publishes without recompiling. Publication
verifies the existing tag rather than asking the workflow token to create one with a target
commit. It does not replace an existing release. Recovering a core-only release dispatches the same independent Mac workflow;
legacy all-platform artifacts are published without an additional Mac build.

If Mac capacity or signing fails after core publication, rerun only the failed Mac job
in the **Fork Mac release** run while its bundle and signing artifacts are retained. The successful
core run stays green and need not run again. If the handoff failed, or those artifacts have expired
and no Mac asset was uploaded, dispatch **Fork Mac release** on main with the original version
and full original commit SHA:

```sh
gh workflow run release-fork-mac.yml --ref main -f version="$version" -f commit="$sha"
```

This repairs only the Mac build and signing, never creates a tag or rebuilds Android,
Linux or Termux installers. The existing core asset inventory and digests must match first. A duplicate dispatch verifies all three
Mac assets if they already exist and skips rebuilding. The old `mac_only=true` input on Fork release
is a compatibility forwarder; new retries should use Fork Mac release directly.
If an attachment upload was interrupted, rerun the original `mac_publish` job while
its signed artifact is retained; it skips only existing byte-identical assets and uploads
the checksum last. If those bytes are no longer available, stop for manual review rather
than overwrite a signed installer. GitHub may reserve an empty asset in the `starter` state after
an upload returns HTTP 502; the workflow stops rather than replacing or deleting it. An operator
must confirm the exact asset is still `starter` with size zero before removing only that empty
placeholder, then rerun the original attachment job with its retained signed artifact.
Never remove a nonempty or uploaded installer. Rerun only the Homebrew job if the tap update failed. For an older combined run, use that run's original
attachment job to resume a partial upload; never rebuild a different signed artifact over it.

This split design requires mutable GitHub releases: an immutable published release cannot accept
later attachments. If that repository policy changes, reassess the release design; do not disable
the setting automatically.

For an older universal APK, **Slim existing Android APK to ARM64** removes the
other three native architectures and signs with the same fork key. It checks
source checksums, matching signing certificates, alignment and ARM64-only
libraries, then adds `-arm64.apk` and `SHA256SUMS-arm64` to the existing release.
Version/package/data remain compatible; use `SHA256SUMS-arm64` for this added APK.

## Mac signing

`FORK_MACOS_APPLE_CERTIFICATE_BASE64` holds the base64-encoded PKCS12 Apple Development
identity; `FORK_MACOS_APPLE_CERTIFICATE_PASSWORD` holds its password. Both are encrypted
Actions secrets. The older `FORK_MACOS_CERTIFICATE_*` self-signed secrets are no longer read.
`scripts/fork-macos-sign.py` selects the identity by its pinned SHA-1 fingerprint and
verifies the identifier, Apple anchor and team `2MC7X68AVT`; the cask checks the same
requirement without pinning the certificate. A renewed certificate from the same team
is expected, but not yet tested, to keep existing Keychain approval. The certificate
expires on 2027-11-02: before then, renew it, replace both secrets and update
`CERTIFICATE_SHA1`.

The fork-owned `mac_signed` job signs the upstream packager's output before publication.
It uses an isolated temporary keychain, preserves native entitlements and installer
layout, and verifies the signed app after extracting both final installers. Its native
regression runs two different signed builds against one test item, in a temporary keychain
and in the runner's login keychain, with interaction disabled. This does not verify the
real user's existing Keychain ACL or GUI.
Missing or mismatched credentials fail Mac signing and attachment, but do not prevent
an already verified core release. There is no unsigned fallback.
The cask template comes from the exact release commit so installation preserves its
identity. GitHub releases may distribute these signatures, but they do not provide
Apple publisher verification or notarization.

## Android signing

The repository needs three encrypted Actions secrets: `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_PASSWORD`. The PKCS12 keystore
contains alias `t3code-ek`. Keep the same key across releases so APKs update
in place. Never commit the key or passwords. The initial key is configured in this
fork's repository secrets; preserve those secrets when migrating the repository.

The APK's versionCode is the workflow run number. Do not move release building
to a new workflow without maintaining a higher versionCode than installed APKs.
Apple Developer ID signing/notarization and iOS distribution require separate credentials;
iOS is outside this Mac/Android/GWDG release workflow.

## Android built-in Tailscale

The APK embeds a Tailscale node (`apps/mobile/modules/t3-tailnet`). Before Gradle,
`.github/actions/build-fork-tailnet` restores `libt3tailnet.so` from Actions cache
when the Go sources, build script and runner NDK compiler fingerprint match, or runs
Go tests and `scripts/build-tailnet-android.sh` to cross-compile `libt3tailnet.so`
for arm64 into the module's uncommitted `jniLibs`. A local build without that library
still works; its Settings report that built-in Tailscale is not part of the build.

## Android build caching

Android uses the Gradle action to retain dependency downloads, transformed JARs
and the local task-output build cache. `--build-cache` enables reuse of cacheable
task outputs. A separate 3 GB ccache retains C/C++ compiler results across `:app`
and every CMake native library (`scripts/fork-sharing-tests.gradle` injects CMake
`ccache` compiler launchers across all Android CMake modules, checks the release
runtime classpath inside the single Gradle run, and skips release vital lint).
R8 code shrinking is off (`-Pandroid.enableMinifyInReleaseBuilds=false`): it took about
six minutes per release and could not be cached, while dex is under a tenth of the
ARM64 APK. Upstream's app config is unchanged. Each build prints ccache hit/miss statistics in
its job summary. Compiler contents and source inputs are validated by ccache,
including when a fallback key restores an older entry.

Only `release-fork.yml` saves Gradle caches. Every other fork check restores them with
`cache-read-only: true`, and `scripts/fork-prune-actions-caches.test.py` enforces it: a second
3 GB set from checks on `main` uses up the repository's 10 GB, and GitHub can then evict the
caches the next release needs. The same test rejects `cache: true` on `setup-vp`, which saves
another 1.3 GB package store per pull request; use `./.github/actions/setup-ci-deps`.

An evicted cache set made one release about 11 minutes slower, so caches that can
never be restored again should not crowd out `main`'s. `fork-actions-cache-prune.yml`
runs `scripts/fork-prune-actions-caches.py` weekly and lists the only caches it may
delete: `setup-go-*` entries (the tailnet action caches its built library instead) and
caches on a merged PR's `refs/pull/<n>/merge` ref. The scheduled run only lists them.
Deleting needs a manual dispatch on `main` with `dry_run` turned off; if any lookup fails
or returns malformed data it deletes nothing. Once several weekly lists look right, the
scheduled run can be switched to delete.

The first cache-enabled run is still cold. For the most reusable cache, dispatch
release builds from `main`: GitHub exposes default-branch caches to later tag
builds, while a cache created only on one release tag is not shared with other
tags. The pipeline still regenerates Android with Expo prebuild; it retains
compiled results outside that generated directory. Actual warm-run timings must
be measured after a successful cache-producing build.
