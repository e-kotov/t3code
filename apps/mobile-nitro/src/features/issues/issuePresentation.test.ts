import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { IssueComment, IssueEvent } from "@t3tools/contracts/issue";
import { mSource } from "gt-i18n";

import { initialIssueSummaryForRoute, issueTimeline } from "./issuePresentation.ts";

describe("initial issue summary", () => {
  const route = {
    environmentId: EnvironmentId.make("a"),
    projectId: ProjectId.make("project"),
    tracker: "github",
    host: "github.com",
    scope: "o/r",
    issueKey: "1",
  };
  const entry = { ...route, key: "1", title: "Known issue" };

  it("uses only the matching list row while an authorized detail read is pending", () => {
    expect(initialIssueSummaryForRoute(entry, route, true)).toBe(entry);
    expect(initialIssueSummaryForRoute(entry, route, false)).toBeNull();
    expect(initialIssueSummaryForRoute(null, route, true)).toBeNull();
    for (const mismatch of [
      { environmentId: EnvironmentId.make("b") },
      { projectId: ProjectId.make("other") },
      { tracker: "gitlab" },
      { host: "other.example" },
      { scope: "other/repo" },
      { key: "2" },
    ]) {
      expect(initialIssueSummaryForRoute({ ...entry, ...mismatch }, route, true)).toBeNull();
    }
  });
});

const comment = (id: string, createdAt: string): IssueComment => ({
  id,
  author: null,
  body: id,
  createdAt,
  url: null,
});

const closed: IssueEvent = {
  id: "closed",
  kind: "closed",
  actor: null,
  createdAt: "2026-11-01T02:00:00Z",
  detail: null,
};

describe("issueTimeline", () => {
  it("interleaves events with comments and drops a comment two pages both carry", () => {
    const timeline = issueTimeline(
      { comments: [comment("b", "2026-11-01T03:00:00Z")], events: [closed] },
      mSource,
      [comment("a", "2026-11-01T01:00:00Z"), comment("b", "2026-11-01T03:00:00Z")],
    );
    expect(
      timeline.map((entry) => (entry.kind === "comment" ? entry.comment.id : "event")),
    ).toEqual(["a", "event", "b"]);
  });
});
