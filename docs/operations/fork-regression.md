# Pre-release regression observation

Before a checkpoint, run **Fork full regression observation** in Actions on the candidate branch. Supply the intended 40-character commit as `expected_sha`. For example, after fetching the fork's main branch:

```sh
gh workflow run fork-upstream-regression.yml --repo e-kotov/t3code --ref main \
  -f expected_sha="$(git rev-parse origin/main)"
```

The scheduled run starts at 03:17 UTC, ahead of the scheduled 04:47 UTC nightly. GitHub may delay runs and main may move. Check the SHA in the summary against the candidate. A different SHA is not evidence for the release; dispatch again on the correct ref. A manual mismatch stops before the matrix. Neither workflow dispatch nor the scheduled regression creates a tag, signs, or publishes.

Read the job summaries and warnings, **not just the workflow conclusion**. These checks are advisory. A failed or skipped suite, a missing result, or a setup timeout is not a pass. Inspect the first failing command and reproduce against the same candidate and its base before attributing a regression to the fork. Do not waive required checks. Keep release approval separate.

The full run exercises the Linux package suites, web and server shards, generated assets and lint, Rust, the built desktop and web clients, release fixtures, macOS mobile static analysis, and the fork's native Go/Kotlin action. It does not duplicate upstream deployment, signing, Windows builds, or performance artifact publication. The runner uses the repository's existing setup actions and GitHub-hosted images; no provider installation, external cache credentials or release secrets are needed.
