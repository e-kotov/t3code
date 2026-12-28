# Idle threads

A long thread costs more to resume once its prompt cache has expired. In
**Settings → Providers**, select a machine and set **Compact idle threads**:

- **When you return** (default) offers to compact a large Claude thread when you
  come back to it.
- **Before the cache expires** compacts a large idle thread once, while it is
  still cached. It works with Claude, Codex and Antigravity. Antigravity needs a
  session that offers `/compact`.
- **Never** turns both off. You can still send `/compact` yourself.

To give your other connected machines the same setting and numbers, select **Use
on all machines**. A machine that runs the original T3 Code takes the setting,
for Claude only, and keeps its fixed values. A Claude account there with its own
idle setting keeps that setting, so **Never** is not available on that machine until
you change the account's setting.

## Change the time and size

With **Before the cache expires**, open **Advanced** to set two numbers for each
provider:

- **Idle time**: how long a thread waits after its last turn. The defaults are 55
  minutes for Claude and Antigravity and 115 minutes for Codex. Claude reports
  when its cache expires, so an up-to-date server compacts at the latest two
  minutes before that.
  The times for Codex and Antigravity are estimates, and a provider can drop its
  cache sooner.
- **Minimum context**: smaller threads are left alone. Enter `200` for 200,000
  tokens, the default.

**Antigravity Orchestrator** uses the Antigravity numbers by default. Choose
**Custom** to give its planner-and-executor models their own thresholds, or
**Off** to stop automatically compacting those models without changing the
setting for other Antigravity models.

Your numbers are kept when you change the machine-wide mode. The arrow beside a
provider restores its defaults. Provider context limits still apply.

## Which threads are compacted

T3 can compact a thread after any completed turn, including one started by an
agent, a scheduled task or a finished background command. It acts at most once
after each turn. It skips working, settled and snoozed threads, subagents, and
Claude threads whose cache expiry is unknown. It also leaves the cache alone if an
enabled scheduled task is due to continue that conversation before or at the
estimated expiry time. If the task is paused or skips that run, T3 can still
compact if the original compaction window is open. This uses Claude's reported
expiry, or an estimate of 60 minutes from turn completion for Antigravity and
120 minutes for Codex. Scheduled tasks that start a fresh session do not count.
After a server restart, recovered timers stop at cache expiry, even if a longer
idle time was configured.

When you use **Use on all machines**, T3 skips machines that cannot apply a
separate Antigravity Orchestrator setting. This keeps those machines from
compacting Orchestrator threads with the regular Antigravity settings instead.

## Older settings

Older versions had **Keep warm**, and let a single thread or Claude account choose
its own idle setting. A machine shows **Older settings** until you choose again if
single threads still warm or compact by themselves, only Claude is covered, or a
Claude account still acts while the machine is set to **Never**:

- A thread set to **Off** in its **Idle cache policy** menu never warms or
  compacts automatically. Choose **Default** to follow the machine again. A
  machine-wide policy takes precedence over older **Keep warm** and **Compact
  before expiry** choices. On a machine with an older T3 Code, a Claude account
  can still override the machine setting.
- **When you return** clears **Keep warm** and **Compact before expiry** from single
  threads, so they do not start again. A thread set to **Off** stays off, and a
  Claude account with its own idle setting follows that setting again. A machine
  with an older T3 Code may need an update first.
