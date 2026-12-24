import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { collectComposerContextReferences } from "@t3tools/shared/composerContextReferences";

import { newThreadReferenceDraft } from "./forkNewThreadReference.logic.ts";

const thread = {
  environmentId: EnvironmentId.make("env"),
  id: ThreadId.make("source"),
  projectId: ProjectId.make("project"),
  title: "Fix the parser",
  branch: "feature/parser" as string | null,
  worktreePath: "/work/parser" as string | null,
};

describe("newThreadReferenceDraft", () => {
  it("reuses the source thread's worktree with a chip naming the source thread", () => {
    const seed = newThreadReferenceDraft(thread, false);
    expect(seed.patch).toEqual({
      environmentId: thread.environmentId,
      projectId: thread.projectId,
      repositories: null,
      workspaceMode: "local",
      baseBranch: "feature/parser",
      referenceWorktree: { path: "/work/parser", branch: "feature/parser" },
    });
    expect(seed.record).toMatchObject({
      kind: "thread",
      environmentId: thread.environmentId,
      threadId: thread.id,
      title: "Fix the parser",
    });
    expect(collectComposerContextReferences(seed.text).map((ref) => ref.contextId)).toEqual([
      seed.record.contextId,
    ]);
  });

  it("keeps a local checkout local and leaves a scratch worktree to the project default", () => {
    expect(
      newThreadReferenceDraft({ ...thread, branch: null, worktreePath: null }, false).patch,
    ).toMatchObject({ workspaceMode: "local", baseBranch: null });
    expect(newThreadReferenceDraft({ ...thread, worktreePath: null }, false).patch).toMatchObject({
      workspaceMode: "local",
      baseBranch: "feature/parser",
    });
    expect(newThreadReferenceDraft(thread, true).patch).toMatchObject({
      workspaceMode: null,
      baseBranch: null,
    });
  });
});
