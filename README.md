# T3 Code EK

[![GitHub Downloads (all assets, all releases)](https://img.shields.io/github/downloads/e-kotov/t3code/total?style=flat&logo=github&label=downloads)](https://github.com/e-kotov/t3code/releases)

A customized fork of [T3 Code](https://github.com/pingdotgg/t3code) for cache control,
Slurm and workflows across multiple machines.

<!-- fork-features:start -->

- **Chat and keyboard:** [configurable Command-D focus for the current composer, with Command-Shift-D for Diffs, opt-in dictation and Mac selected-text Find preserved](docs/user/focus-composer.md).
- **Cache and context:** [machine-wide idle policies with pluggable provider timers and context cutoffs for Claude, Codex and Antigravity](docs/user/cache-warming.md); Claude, Codex, Pi and Gemini 4 Neon context and cache HUDs with cache-expiry sorting; context usage and a compact action on mobile.
- **Usage and quotas:** provider and HTTP quota readouts in the chat header with 5-hour and weekly bars, model-aware switching and a compact popup, plus quota-source bars on the Usage page; Claude, Codex and Antigravity threads stopped by a usage limit also resume when quota returns before the scheduled reset; official Codex task quota consumption on each thread; local desktop window RPC WebSocket payload traffic totals for environments other than the primary connection.
- **Machines and HPC:** Slurm job status and time left in the header and filter menu; sidebar machine shelves with folding, machine filters, project grouping and open-thread counts; conversation sorting and grouping on web and mobile, reversed by selecting a sort again; the active machine in the thread header; machine names on thread links with subagent markers, and server label overrides; Working-only filters with an active filter indicator, visible section dividers and optional Working-first order; desktop opt-in live updates for running threads on authenticated remote machines.
- **Browser:** togglable browser proxy defaults and per-request routes; BetterWright pages handed to T3 clients, with an SSH viewer when the desktop stream fails.
- **Providers and automations:** Claude Artifacts for selected delegates; Codex and Pi launched with their own analytics, feedback uploads and telemetry off; Antigravity over ACP with a custom client name, token and cache context, a browser preflight, and settled-turn background command and one-shot timer detaching; scheduled task search, a configurable default thread destination, and model and effort selection for agent-created tasks; [each provider can start new threads in its own permission mode instead of the environment default](docs/user/permission-modes.md).
- **Devices and Android:** [custom device commands in the command palette, on desktop and through Termux](docs/user/device-commands.md); service health checks and utility processes; the phone's server shared over the built-in tailnet and linked to Android; Android shares into a new or an existing conversation; direct agent notifications with opt-in subagent completion alerts; settle, snooze, retitle, view scheduled tasks and find text from an open thread on React Native and Nitro; link saved machines, renew and forget linked environments from machine settings in React Native and Nitro.
- **Everyday tools:** assistant citations with in-place comments, Android passage reveal, and mobile table text selection; comments on source files and rendered Markdown (including subline quotes and external files); [custom editors and open-in options](docs/user/editors.md); an optional Chromium PDF viewer on desktop, set in Settings or the PDF header; open a PDF in a Mac app chosen from those macOS lists, with remote PDFs opened as local copies that keep your notes; recent custom snooze dates in context and bulk menus; Nitro HTML artifact previews use a validated numeric pixel height and preserve sandbox and source escaping; PDF previews draw the page in view before the pages around it; comment on text selected in a PDF, sending the quote and its pages to the composer; settling the open thread stays on it by default, or opens a new chat or the next thread; a new thread started with the selected conversation attached; paste as plain text, and Enter on an effort closes the model picker; models reordered by dragging in provider settings, and in the model picker (favorites included) while Cmd or Ctrl is held, with Enable all and Disable all limited to the models a filter matches; a keyboard shortcut (Option+Command+F, Ctrl+Alt+F elsewhere) that filters the sidebar to the open thread's project or clears that filter.
- **Releases:** [fork builds and updates for macOS, Android and Termux, with fork telemetry and update policies](docs/user/fork-install.md).
- **Composer and chat:** [optional typing or pasting on selected assistant text to start a citation comment](docs/user/composer.md); macOS back and forward trackpad swipes with finger-lift timing and clearer progress; Thread tree: see the thread an agent launched a thread from and every thread it started, across linked environments; dual-format (Markdown + formatted HTML) and stripped plain-text copy buttons on assistant replies and blockquotes; the latest reply's time while its response is still running or waiting, updated as text arrives, on web, desktop and both mobile apps; turn duration and estimated output token speed next to the settled reply timestamp on desktop, web and both mobile apps; Threads tab: the thread tree beside the chat, plus the threads that launched, messaged, linked or read a thread, across linked environments; agent guidance that keeps thread links out of code spans so they render as thread chips.

<!-- fork-features:end -->

## Install this fork

[Installation, updates and platform limits](docs/user/fork-install.md) ·
[Download EK releases](https://github.com/e-kotov/t3code/releases)

```sh
brew install --cask e-kotov/tap/t3-code-ek
```

Mac builds are **not Apple signed or notarized**. Android APKs are signed with the
fork's key. iOS, Windows, Intel Mac and Linux ARM64 installers are not supplied or
tested. Linux desktop GUI is not built or tested; Linux x64 server/web and native
Termux ARM64 archives are available. See the install guide for verification limits.

## Documentation and development

[User guides](docs/user) · [Fork release operations](docs/operations/fork-release.md) ·
[Fork development rules](.agents/skills/fork-development/SKILL.md) ·
[Source architecture](docs/internals/overview.md)

This fork is independent of upstream. For upstream's project description,
installation and community, see the [original README](https://github.com/pingdotgg/t3code/blob/main/README.md).
Upstream installers install upstream T3 Code and do not include these fork features.
