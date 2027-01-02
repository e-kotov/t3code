import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  type IssueListEntry,
  type IssueListResult,
  IssueTrackerKind,
  type IssueTrackerSummary,
} from "@t3tools/contracts/issue";
import { describe, expect, it } from "vite-plus/test";

import {
  applyIssueContinuations,
  continueIssuePage,
  groupIssues,
  holdIssuePages,
  issueCursorsForHost,
  issueFilterScopes,
  rereadIssuePage,
} from "./issueList.ts";

const environmentId = "env-1" as EnvironmentId;
const api = "api" as ProjectId;

function entry(overrides: Partial<IssueListEntry> & { key: string }): IssueListEntry {
  return {
    tracker: "github" as IssueTrackerKind,
    host: "github.com",
    scope: "acme/api",
    displayKey: `#${overrides.key}`,
    title: `Issue ${overrides.key}`,
    url: `https://github.com/acme/api/issues/${overrides.key}`,
    author: null,
    state: { category: "open", name: "open" },
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    closedAt: null,
    assignees: [],
    labels: [],
    commentCount: 0,
    projectId: api,
    projectTitle: "api",
    ...overrides,
  };
}

function answer(overrides: Partial<IssueListResult>): IssueListResult {
  return { viewers: {}, trackers: [], entries: [], errors: [], nextCursors: {}, ...overrides };
}

function hold(first: IssueListResult) {
  return holdIssuePages([[environmentId, first]], new Map()).get(environmentId)!;
}

describe("continueIssuePage", () => {
  const failure = { projectId: api, projectTitle: "api", message: "rate limited" };
  const firstPageFailure = { projectId: "web" as ProjectId, projectTitle: "web", message: "boom" };
  const cursors = { "github.com acme/api": "c1", "linear.app ENG": "l1" };

  it("drops a continuation's error once a retry of the same cursors works", () => {
    const first = hold(answer({ errors: [firstPageFailure], nextCursors: cursors }));
    const failed = continueIssuePage(
      first,
      answer({ errors: [failure], nextCursors: cursors }),
      cursors,
    );
    expect(failed.errors.map((error) => error.message)).toEqual(["boom", "rate limited"]);
    // The server keeps a failed scope's cursor, so only a retry may ask for that page again.
    expect(failed.moreFailed).toBe(true);
    const retried = continueIssuePage(failed, answer({ entries: [entry({ key: "2" })] }), cursors);
    // The first page's failure has no cursor, so no continuation retried it.
    expect(retried.errors.map((error) => error.message)).toEqual(["boom"]);
    expect(retried.moreFailed).toBe(false);
  });

  it("moves only the cursors asked for and keeps the other trackers' errors", () => {
    const first = hold(answer({ nextCursors: cursors }));
    const linear = issueCursorsForHost(cursors, "linear.app");
    expect(linear).toEqual({ "linear.app ENG": "l1" });
    const linearFailed = continueIssuePage(
      first,
      answer({ errors: [failure], nextCursors: linear }),
      linear,
    );
    const github = issueCursorsForHost(linearFailed.nextCursors, "github.com");
    const next = continueIssuePage(
      linearFailed,
      answer({ entries: [entry({ key: "2" })], nextCursors: { "github.com acme/api": "c2" } }),
      github,
    );
    expect(next.nextCursors).toEqual({ "github.com acme/api": "c2", "linear.app ENG": "l1" });
    expect(next.errors).toEqual([failure]);
    const done = continueIssuePage(
      next,
      answer({}),
      issueCursorsForHost(next.nextCursors, "github.com"),
    );
    expect(done.nextCursors).toEqual({ "linear.app ENG": "l1" });
  });
});

describe("holdIssuePages", () => {
  it("keeps the loaded pages when a refresh after a ticket action changes the first page", () => {
    const cursors = { "github.com acme/api": "page-2" };
    const first = answer({ entries: [entry({ key: "3" })], nextCursors: cursors });
    const continued = continueIssuePage(
      hold(first),
      answer({ entries: [entry({ key: "2" }), entry({ key: "1" })] }),
      cursors,
    );
    // Closing #1 moves it to the top of the first page the refresh reads.
    const refreshed = answer({
      entries: [entry({ key: "1", updatedAt: "2026-10-02T00:00:00.000Z" }), entry({ key: "3" })],
      nextCursors: cursors,
    });
    const held = holdIssuePages(
      [[environmentId, refreshed]],
      new Map([[environmentId, continued]]),
    ).get(environmentId)!;
    expect(held.entries.map((issue) => issue.key)).toContain("2");
  });

  it("keeps a continuation that answers after a refresh replaced its first page", () => {
    const cursors = { "github.com acme/api": "page-2" };
    const first = answer({ entries: [entry({ key: "3" })], nextCursors: cursors });
    const page = hold(first);
    const refreshed = answer({
      entries: [entry({ key: "4" }), entry({ key: "3" })],
      nextCursors: cursors,
    });
    const pages = holdIssuePages([[environmentId, refreshed]], new Map([[environmentId, page]]));
    const continued = applyIssueContinuations(pages, [[environmentId, refreshed]], "", [
      { environmentId, page, result: answer({ entries: [entry({ key: "2" })] }), cursors },
    ]);
    const held = holdIssuePages([[environmentId, refreshed]], continued).get(environmentId)!;
    expect(held.entries.map((issue) => issue.key)).toEqual(["3", "2"]);
    expect(held.rereading).toBe(refreshed);
  });

  it("starts over when the list's filters change", () => {
    const cursors = { "github.com acme/api": "page-2" };
    const first = holdIssuePages(
      [[environmentId, answer({ entries: [entry({ key: "3" })], nextCursors: cursors })]],
      new Map(),
      "open",
    ).get(environmentId)!;
    const continued = continueIssuePage(first, answer({ entries: [entry({ key: "2" })] }), cursors);
    const closed = answer({ entries: [entry({ key: "1" })], nextCursors: cursors });
    const held = holdIssuePages(
      [[environmentId, closed]],
      new Map([[environmentId, continued]]),
      "closed",
    ).get(environmentId)!;
    expect(held.entries.map((issue) => issue.key)).toEqual(["1"]);
    expect(held.nextCursors).toEqual(cursors);
  });

  it("keeps a machine's loaded pages when another machine joins the list", () => {
    const cursors = { "github.com acme/api": "page-2" };
    const first = answer({ entries: [entry({ key: "3" })], nextCursors: cursors });
    const keys = new Map([[environmentId, "open"]]);
    const page = holdIssuePages([[environmentId, first]], new Map(), keys).get(environmentId)!;
    const continued = continueIssuePage(page, answer({ entries: [entry({ key: "2" })] }), cursors);
    const peer = "env-2" as EnvironmentId;
    const held = holdIssuePages(
      [
        [environmentId, first],
        [peer, answer({})],
      ],
      new Map([[environmentId, continued]]),
      new Map([...keys, [peer, "open"]]),
    ).get(environmentId)!;
    expect(held.entries.map((issue) => issue.key)).toEqual(["3", "2"]);
  });

  it("reads the loaded pages again, dropping a continuation ticket closed out of an open list", async () => {
    const cursors = { "github.com acme/api": "page-2" };
    const firstPage = [entry({ key: "4" }), entry({ key: "3" })];
    const continued = continueIssuePage(
      hold(answer({ entries: firstPage, nextCursors: cursors })),
      answer({ entries: [entry({ key: "2" }), entry({ key: "1" })] }),
      cursors,
    );
    // Closing #2 leaves the open first page as it was.
    const refreshed = answer({ entries: firstPage, nextCursors: cursors });
    const held = holdIssuePages(
      [[environmentId, refreshed]],
      new Map([[environmentId, continued]]),
    ).get(environmentId)!;
    expect(held.rereading).toBe(refreshed);
    const asked: unknown[] = [];
    const reread = await rereadIssuePage({ ...held, rereading: refreshed }, async (next) => {
      asked.push(next);
      return answer({ entries: [entry({ key: "1" })] });
    });
    expect(asked).toEqual([cursors]);
    expect(reread.entries.map((issue) => issue.key)).toEqual(["4", "3", "1"]);
    expect(reread.nextCursors).toEqual({});
    expect(
      holdIssuePages([[environmentId, refreshed]], new Map([[environmentId, reread]])).get(
        environmentId,
      ),
    ).toBe(reread);
  });
});

describe("issueFilterScopes", () => {
  const tracker = (overrides: Partial<IssueTrackerSummary>): IssueTrackerSummary =>
    ({
      tracker: "linear",
      host: "linear.app",
      projectCount: 1,
      capabilities: { labels: true, assignees: true },
      configured: true,
      detail: null,
      ...overrides,
    }) as IssueTrackerSummary;
  const linearRow = entry({
    key: "ENG-1",
    tracker: "linear" as IssueTrackerKind,
    host: "linear.app",
    scope: "ENG",
  });

  it("offers a bound standalone tracker's scope, named by the rows it listed", () => {
    const held = new Map([
      [
        environmentId,
        hold(
          answer({
            trackers: [tracker({})],
            entries: [linearRow, { ...linearRow, key: "ENG-2" }],
          }),
        ),
      ],
    ]);
    expect(issueFilterScopes(held, [])).toEqual([
      {
        environmentId,
        input: { projectId: api, tracker: "linear", host: "linear.app", scope: "ENG" },
      },
    ]);
  });
});

describe("groupIssues", () => {
  const github = {
    tracker: IssueTrackerKind.make("github"),
    host: "github.com",
    projectCount: 1,
    capabilities: {
      create: false,
      edit: false,
      comment: false,
      labels: true,
      assignees: true,
      reactions: false,
      templates: false,
      linkedPullRequests: false,
      events: false,
      search: false,
    },
    configured: true,
    detail: null,
  } satisfies IssueTrackerSummary;

  it("folds apostrophes, accents and Greek case only for fallback issue matching", () => {
    const straight = entry({ key: "1", title: "L'Été Σίσυφος", displayKey: "O'1" });
    const curly = entry({ key: "2", title: "L’Été Σίσυφος", displayKey: "O’1" });
    const other = entry({ key: "3" });
    const held = holdIssuePages(
      [[environmentId, answer({ trackers: [github], entries: [straight, curly, other] })]],
      new Map(),
    );
    for (const query of ["l'ete", "l’ete", "l‘ete", "o’1", "o'1", "ΣΊΣΥΦΟΣ"]) {
      const rows = groupIssues(held, query, [])[0]!.rows;
      expect(
        rows.map(({ key, url, title, displayKey, environmentId }) => ({
          key,
          url,
          title,
          displayKey,
          environmentId,
        })),
      ).toEqual(
        [straight, curly].map(({ key, url, title, displayKey }) => ({
          key,
          url,
          title,
          displayKey,
          environmentId,
        })),
      );
    }
    const serverSearch = holdIssuePages(
      [
        [
          environmentId,
          answer({
            trackers: [{ ...github, capabilities: { ...github.capabilities, search: true } }],
            entries: [other],
          }),
        ],
      ],
      new Map(),
    );
    expect(groupIssues(serverSearch, "doesn't match", [])[0]!.rows.map(({ key }) => key)).toEqual([
      "3",
    ]);
  });

  it("lists an issue once when two environments hold the same repository", () => {
    const page = answer({
      trackers: [github],
      entries: [entry({ key: "1" }), entry({ key: "2" })],
    });
    const held = holdIssuePages(
      [
        [environmentId, page],
        [
          "env-2" as EnvironmentId,
          answer({
            ...page,
            entries: page.entries.map((row) => ({ ...row, projectId: "other" as ProjectId })),
          }),
        ],
      ],
      new Map(),
    );
    const [group] = groupIssues(held, "", []);
    expect(group!.rows.map((row) => row.displayKey)).toEqual(["#1", "#2"]);
  });

  it("deduplicates only verified public GitHub issue paths and preserves the first routing row", () => {
    const canonical = entry({ key: "7" });
    const upper = entry({
      key: "7",
      scope: "Acme/API",
      url: "https://GITHUB.COM/Acme/API/issues/7",
      projectId: "other" as ProjectId,
    });
    const peer = "env-2" as EnvironmentId;
    for (const [first, second] of [
      [canonical, upper],
      [upper, canonical],
    ] as const) {
      const held = holdIssuePages(
        [
          [environmentId, answer({ trackers: [github], entries: [first] })],
          [peer, answer({ trackers: [github], entries: [second] })],
        ],
        new Map(),
      );
      expect(groupIssues(held, "", [])[0]!.rows).toEqual([{ ...first, environmentId }]);
    }
    const custom = { ...github, host: "git.example" };
    const linear = { ...github, tracker: IssueTrackerKind.make("linear") };
    const distinct = [
      entry({ key: "8" }),
      entry({ key: "8", url: upper.url }),
      entry({ key: "7", scope: "other/api", url: upper.url }),
      entry({ key: "7", scope: "other/api", url: "https://github.com/other/api/issues/7" }),
      entry({ key: "7", url: `${upper.url}?token=AbC` }),
      entry({ key: "7", url: `${upper.url}?token=abc` }),
      entry({ key: "7", url: `${upper.url}#Comment` }),
      entry({ key: "7", url: `${upper.url}#comment` }),
      entry({ key: "7", url: `${upper.url}/` }),
      entry({ key: "7", url: `${upper.url}\n` }),
      entry({ key: "7", url: upper.url.replace("GITHUB.COM", "GITHUB.COM:443") }),
      entry({ key: "7", url: upper.url.replace("GITHUB.COM", "user@GITHUB.COM") }),
      entry({ key: "7", url: upper.url.replace("Acme", "%41cme") }),
      entry({ key: "7", host: custom.host, url: "https://git.example/Acme/API/issues/7" }),
      entry({ key: "7", host: custom.host, url: "https://git.example/acme/api/issues/7" }),
      entry({ key: "7", tracker: linear.tracker, url: canonical.url }),
      entry({ key: "7", tracker: linear.tracker, url: "https://github.com/ACME/API/issues/7" }),
    ];
    // The existing exact-URL behavior also deduplicates raw identical URLs.
    const expected = distinct.filter(
      (row, i) => distinct.findIndex((other) => other.url === row.url) === i,
    );
    const held = holdIssuePages(
      [
        [environmentId, answer({ trackers: [github], entries: [canonical] })],
        [peer, answer({ trackers: [github, custom, linear], entries: [upper, ...distinct] })],
      ],
      new Map(),
    );
    const rows = groupIssues(held, "", []).flatMap((group) => group.rows);
    expect(rows).toHaveLength(expected.length + 1);
    expect(rows).toContainEqual({ ...canonical, environmentId });
    for (const row of expected) expect(rows).toContainEqual({ ...row, environmentId: peer });
  });

  it("takes from a saved list only what no other environment has answered", () => {
    const own = { scope: "acme/own", url: "https://github.com/acme/own/issues/5" };
    const saved = {
      ...answer({
        trackers: [github],
        entries: [
          entry({ key: "1", title: "Old title" }),
          entry({ key: "2", title: "Closed since" }),
          entry({ key: "5", ...own }),
        ],
      }),
      saved: true,
    };
    const { projectId, tracker, host, scope } = entry({ key: "1" });
    const fresh = answer({
      trackers: [github],
      entries: [entry({ key: "1" })],
      scopes: [{ projectId, tracker, host, scope }],
    });
    const answers = [
      [environmentId, saved],
      ["env-2" as EnvironmentId, fresh],
    ] as const;
    const held = holdIssuePages(answers, new Map());
    const [group] = groupIssues(held, "", []);
    expect(group!.rows.map((row) => row.title)).toEqual(["Issue 5", "Issue 1"]);
    expect(issueFilterScopes(held, []).map((offered) => offered.input.scope)).toEqual([scope]);
  });
});
