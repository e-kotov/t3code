import { mergeSharedText, type ParsedIncomingShare } from "./incomingShareModel.ts";

/** A conversation or a new conversation draft a share can go into. */
export interface ForkShareDestination {
  readonly environmentId: string;
  readonly threadId: string;
  readonly newChat?: { readonly projectId: string | null };
}

export interface ForkNewShareTarget {
  readonly environmentId: string;
  readonly projectId: string | null;
}

export interface ForkShareThread extends ForkShareDestination {
  readonly title: string;
  readonly projectName: string;
  readonly environmentName: string;
  readonly updatedAt: string;
}

/**
 * The share being imported, saved beside the drafts. `chosen` reserves a conversation before
 * anything is written to it; `merged` means its draft already holds the content, so a relaunch
 * only acknowledges the share instead of adding it twice.
 */
export interface ForkPendingShare {
  readonly version: 1;
  readonly fingerprint: string;
  readonly destination: ForkShareDestination;
  readonly phase: "chosen" | "merged";
}

export interface ForkShareSnapshot {
  readonly share: ParsedIncomingShare;
  readonly current: ForkShareDestination | null;
  /** A conversation an interrupted import already reserved; only it can take the share. */
  readonly reserved: ForkShareDestination | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly visible: boolean;
}

export const sameForkShareDestination = (left: ForkShareDestination, right: ForkShareDestination) =>
  left.environmentId === right.environmentId && left.threadId === right.threadId;

export function filterForkShareThreads(threads: ReadonlyArray<ForkShareThread>, query: string) {
  const words = query.toLocaleLowerCase().trim().split(/\s+/);
  return threads
    .filter((thread) =>
      words.every((word) =>
        `${thread.title} ${thread.projectName}`.toLocaleLowerCase().includes(word),
      ),
    )
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function decodeForkPendingShare(raw: string | undefined): ForkPendingShare | null {
  if (raw === undefined) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const record = value as Partial<ForkPendingShare>;
    const destination = record.destination;
    if (
      record.version !== 1 ||
      typeof record.fingerprint !== "string" ||
      (record.phase !== "chosen" && record.phase !== "merged") ||
      typeof destination?.environmentId !== "string" ||
      typeof destination.threadId !== "string" ||
      (destination.newChat !== undefined &&
        (destination.newChat === null ||
          (destination.newChat.projectId !== null &&
            typeof destination.newChat.projectId !== "string")))
    ) {
      return null;
    }
    return {
      version: 1,
      fingerprint: record.fingerprint,
      destination: {
        environmentId: destination.environmentId,
        threadId: destination.threadId,
        ...(destination.newChat === undefined ? {} : { newChat: destination.newChat }),
      },
      phase: record.phase,
    };
  } catch {
    return null;
  }
}

/** Adds shared text to a draft unless a retried import already put it there. */
export function mergeSharedTextOnce(existing: string, shared: string): string {
  const clean = shared.trim();
  if (clean.length > 0 && existing.includes(clean)) return existing;
  return mergeSharedText(existing, shared);
}

export interface ForkShareControllerDeps {
  readonly readPending: () => Promise<ForkPendingShare | null>;
  readonly writePending: (pending: ForkPendingShare | null) => Promise<void>;
  readonly currentThread: () => ForkShareDestination | null;
  /** An error message when the conversation cannot take the share now. */
  readonly validate: (destination: ForkShareDestination) => string | null;
  readonly moveBlockReason: (
    share: ParsedIncomingShare,
    destination: ForkShareDestination,
  ) => Promise<string | null>;
  /** `resumed` retries a reserved import, whose text may already be in the draft. */
  readonly apply: (
    share: ParsedIncomingShare,
    destination: ForkShareDestination,
    resumed: boolean,
  ) => Promise<void>;
  readonly newChatDestination: (target: ForkNewShareTarget) => ForkShareDestination | null;
  /** Acknowledges the native share and removes its temporary files. */
  readonly release: (share: ParsedIncomingShare) => Promise<void>;
  readonly nextShare: () => ParsedIncomingShare | null;
  readonly openDestination: (destination: ForkShareDestination) => void;
  readonly showSheet: () => void;
  readonly hideSheet: () => void;
  readonly showWaiting: () => void;
  readonly errorText: (error: unknown) => string;
  readonly noServerText: () => string;
}

export function makeForkShareController(deps: ForkShareControllerDeps) {
  let snapshot: ForkShareSnapshot | null = null;
  const listeners = new Set<() => void>();
  const set = (next: ForkShareSnapshot | null) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };
  const patch = (fields: Partial<ForkShareSnapshot>) => {
    if (snapshot !== null) set({ ...snapshot, ...fields });
  };
  const idle = () => snapshot !== null && !snapshot.busy;

  async function acknowledge(share: ParsedIncomingShare, destination?: ForkShareDestination) {
    await deps.release(share);
    await deps.writePending(null);
    const next = deps.nextShare();
    set(null);
    if (next === null) deps.hideSheet();
    if (destination !== undefined) deps.openDestination(destination);
    return next;
  }

  async function finish(share: ParsedIncomingShare, destination?: ForkShareDestination) {
    const next = await acknowledge(share, destination);
    if (next !== null) await offer(next);
  }

  function fail(error: unknown, reserved: ForkShareDestination | null) {
    patch({ busy: false, visible: true, error: deps.errorText(error), reserved });
  }

  async function choose(destination: ForkShareDestination) {
    if (!idle()) return;
    const { share, reserved } = snapshot!;
    if (reserved !== null && !sameForkShareDestination(reserved, destination)) return;
    const problem = deps.validate(destination);
    if (problem !== null) {
      patch({ error: problem });
      return;
    }
    patch({ busy: true, error: null, reserved: destination });
    const pending = { version: 1 as const, fingerprint: share.fingerprint, destination };
    try {
      await deps.writePending({ ...pending, phase: "chosen" });
      await deps.apply(share, destination, reserved !== null);
      await deps.writePending({ ...pending, phase: "merged" });
      await finish(share, destination);
    } catch (error) {
      fail(error, destination);
    }
  }

  let acceptingOffer = false;
  async function offer(share: ParsedIncomingShare) {
    if (snapshot?.share.fingerprint === share.fingerprint) {
      if (!snapshot.visible) deps.showWaiting();
      return;
    }
    if (snapshot !== null || acceptingOffer) return;
    acceptingOffer = true;
    let next: ParsedIncomingShare | null = null;
    try {
      const pending = await deps.readPending();
      const ours = pending?.fingerprint === share.fingerprint ? pending : null;
      if (pending !== null && ours === null) await deps.writePending(null);
      if (ours?.phase === "merged") {
        next = await acknowledge(
          share,
          ours.destination.newChat === undefined ? undefined : ours.destination,
        );
      } else {
        set({
          share,
          current: deps.currentThread(),
          reserved: ours?.destination ?? null,
          busy: false,
          error: null,
          visible: true,
        });
        deps.showSheet();
      }
    } finally {
      acceptingOffer = false;
    }
    if (next !== null) await offer(next);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    offer,
    choose,
    async retry() {
      const reserved = snapshot?.reserved;
      if (reserved != null) await choose(reserved);
    },
    async newChat(target: ForkNewShareTarget) {
      if (!idle() || snapshot!.reserved !== null) return;
      const destination = deps.newChatDestination(target);
      if (destination === null) {
        patch({ error: deps.noServerText() });
        return;
      }
      await choose(destination);
    },
    /** Frees a reservation nothing was written to, so another conversation can take the share. */
    async move() {
      if (!idle() || snapshot!.reserved === null) return;
      const { share, reserved } = snapshot!;
      patch({ busy: true });
      try {
        const problem = await deps.moveBlockReason(share, reserved!);
        if (problem !== null) {
          patch({ busy: false, error: problem });
          return;
        }
        await deps.writePending(null);
        patch({ busy: false, reserved: null, error: null });
      } catch (error) {
        fail(error, reserved);
      }
    },
    async discard() {
      if (!idle()) return;
      patch({ busy: true, error: null });
      try {
        await finish(snapshot!.share);
      } catch (error) {
        fail(error, snapshot!.reserved);
      }
    },
    /** The sheet was swiped away: the share stays pending behind a "waiting" notice. */
    close() {
      if (snapshot === null || !snapshot.visible) return;
      patch({ visible: false });
      deps.showWaiting();
    },
    reopen() {
      if (snapshot === null) return;
      patch({ visible: true });
      deps.showSheet();
    },
  };
}

export type ForkShareController = ReturnType<typeof makeForkShareController>;
