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

Your numbers are kept when you choose another setting. The arrow beside a
provider restores its defaults. Provider context limits still
apply.

## Which threads are compacted

T3 can compact a thread after any completed turn, including one started by an
agent, a scheduled task or a finished background command. It acts at most once
after each turn. It skips working, settled and snoozed threads, subagents, and
Claude threads whose cache expiry is unknown. The server must be running when the
time is up.

## Older settings

Older versions had **Keep warm**, and let a single thread or Claude account choose
its own idle setting. A machine shows **Older settings** until you choose again if
single threads still warm or compact by themselves, only Claude is covered, or a
Claude account still acts while the machine is set to **Never**:

- **Before the cache expires** and **Never** apply to every thread on the machine. A
  machine with an older T3 Code cannot override a Claude account's own setting. It
  offers **Never** once you change that account's setting.
- **When you return** clears **Keep warm** and **Compact before expiry** from single
  threads, so they do not start again. A thread set to **Off** stays off, and a
  Claude account with its own idle setting follows that setting again. A machine
  with an older T3 Code may need an update first.
