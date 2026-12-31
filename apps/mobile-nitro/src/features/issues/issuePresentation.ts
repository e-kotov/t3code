import { issueEventSentence } from "@t3tools/client-runtime/issue-presentation";
import type { IssueComment, IssueDetail, IssueEvent, IssueState } from "@t3tools/contracts/issue";

import type { MessageResolver } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";

/** A list row is a read-only loading hint, never a substitute for an authorized detail read. */
export function initialIssueSummaryForRoute<
  Summary extends {
    readonly environmentId: string;
    readonly projectId: string;
    readonly host: string;
    readonly tracker: string;
    readonly scope: string;
    readonly key: string;
  },
>(
  summary: Summary | null,
  route: Pick<
    DetailRoutes["Issue"],
    "environmentId" | "projectId" | "tracker" | "host" | "scope" | "issueKey"
  >,
  canShow: boolean,
): Summary | null {
  return canShow &&
    summary &&
    summary.environmentId === route.environmentId &&
    summary.projectId === route.projectId &&
    summary.tracker === route.tracker &&
    summary.host === route.host &&
    summary.scope === route.scope &&
    summary.key === route.issueKey
    ? summary
    : null;
}

import type { Tone } from "../pull-requests/pullRequestPresentation.ts";

// Open and completed wear the pull request colors for open and merged; closed any other way
// than completed is grey, because work that stopped must not look like work that finished.
export function issueStatus(state: IssueState): {
  readonly label: string;
  readonly icon: string;
  readonly tone: Tone;
} {
  if (state.category === "open")
    return { label: state.name, icon: "git.issue", tone: "success" } as const;
  if (state.closeReason !== undefined && state.closeReason !== "completed")
    return { label: state.name, icon: "slash.circle", tone: "muted" } as const;
  return { label: state.name, icon: "checkmark.circle", tone: "merged" } as const;
}

export type IssueTimelineEntry =
  | { readonly kind: "comment"; readonly comment: IssueComment }
  | { readonly kind: "event"; readonly event: IssueEvent; readonly sentence: string };

/** Comments and events in the order they happened. */
export function issueTimeline(
  detail: Pick<IssueDetail, "comments" | "events">,
  resolve: MessageResolver,
  olderComments: ReadonlyArray<IssueComment> = [],
): ReadonlyArray<IssueTimelineEntry> {
  const seen = new Set<string>();
  const comments = [...olderComments, ...detail.comments].filter((comment) => {
    if (seen.has(comment.id)) return false;
    seen.add(comment.id);
    return true;
  });
  return [
    ...comments.map((comment) => ({
      at: Date.parse(comment.createdAt),
      entry: { kind: "comment", comment } as const,
    })),
    ...detail.events.map((event) => ({
      at: Date.parse(event.createdAt),
      entry: { kind: "event", event, sentence: issueEventSentence(event, resolve) } as const,
    })),
  ]
    .sort((left, right) => left.at - right.at)
    .map(({ entry }) => entry);
}
