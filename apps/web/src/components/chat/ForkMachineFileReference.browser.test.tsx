import { expect, it, vi } from "vite-plus/test";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { createRef, type ComponentProps } from "react";
import type { LegendListRef } from "@legendapp/list/react";
import "~/index.css";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import { render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import ChatMarkdown from "../ChatMarkdown";
import { MessagesTimeline } from "./MessagesTimeline";
import { FileMarkdownPreview } from "../files/FileMarkdownPreview";
import { markdownPieces } from "../files/markdownPieces";
import { PullRequestMarkdown } from "../pullRequest/PullRequestMarkdown";
import { ForkMachineFileReferenceView } from "./ForkMachineFileReference";

const reference = { environmentId: "linux", path: "/work/report #100%.pdf", line: 42 };
const threadRef = {
  environmentId: EnvironmentId.make("mac"),
  threadId: ThreadId.make("reply-thread"),
};

it("displays the exact destination but never copies on render; a deliberate click copies the path", async () => {
  const onCopy = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      copied={false}
      onCopy={onCopy}
    />,
  );
  const shown = screen.getByText("Linux · report #100%.pdf:42");
  await expect.element(shown).toBeVisible();
  await shown.hover();
  expect(onCopy).not.toHaveBeenCalled();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Copy path" }).click();
  expect(onCopy).toHaveBeenCalledExactlyOnceWith(reference.path);
});

it("offers the explicit file picker only on a connected, known machine", async () => {
  const onBrowse = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      copied={false}
      onCopy={vi.fn()}
      onBrowse={onBrowse}
    />,
  );
  const picker = screen.getByRole("button", { name: "File picker" });
  await picker.hover();
  expect(onBrowse).not.toHaveBeenCalled();
  await picker.click();
  expect(onBrowse).toHaveBeenCalledTimes(1);
  await screen.rerender(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected={false}
      copied={false}
      onCopy={vi.fn()}
      onBrowse={onBrowse}
    />,
  );
  await expect.element(picker).not.toBeInTheDocument();
});

it.each([null, "Linux"])("shows the named machine as unknown or disconnected", async (label) => {
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label={label}
      connected={false}
      copied={false}
      onCopy={vi.fn()}
    />,
  );
  await expect.element(screen.getByText("(Not connected)")).toBeVisible();
  if (label === null) await expect.element(screen.getByText("(Unknown machine)")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Copy path" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
});

it.each([false, true])(
  "renders assistant timeline references (streaming: %s)",
  async (streaming) => {
    const href = formatMachineFileReference(reference)!;
    const text = `[Report](${href}) and \`${href}\``;
    using openFile = vi.spyOn(useRightPanelStore.getState(), "openFile");
    const props: ComponentProps<typeof MessagesTimeline> = {
      isWorking: streaming,
      listRef: createRef<LegendListRef | null>(),
      latestRun: null,
      turnDiffSummaries: [],
      runs: [],
      routeThreadKey: `mac:reply-thread-${streaming}`,
      onOpenThread: () => {},
      onForkFromRun: async () => {},
      supportsConversationRollback: false,
      onRevertToTurnCount: () => {},
      isRevertingCheckpoint: false,
      onImageExpand: () => {},
      activeThreadEnvironmentId: threadRef.environmentId,
      markdownCwd: "/work",
      resolvedTheme: "light",
      timestampFormat: "locale",
      workspaceRoot: "/work",
      anchorMessageId: null,
      onAnchorReady: () => {},
      onAnchorSizeChanged: () => {},
      contentInsetEndAdjustment: 0,
      emptyPlaceholderInset: 0,
      liveFollowEnabled: true,
      onIsAtEndChange: () => {},
      timelineEntries: [
        {
          id: "entry-reply",
          kind: "message",
          createdAt: "2026-03-17T19:12:28.000Z",
          message: {
            id: MessageId.make("reply"),
            role: "assistant",
            text,
            runId: null,
            createdAt: "2026-03-17T19:12:28.000Z",
            updatedAt: "2026-03-17T19:12:28.000Z",
            streaming,
          },
        },
      ],
    };
    const container = document.createElement("div");
    container.style.cssText =
      "height: 1200px; width: 900px; display: flex; flex-direction: column;";
    await using screen = await render(<MessagesTimeline {...props} />, { container });
    const shown = screen.getByText("linux · report #100%.pdf:42");
    await expect.element(shown.first()).toBeVisible();
    const references = screen.container.querySelectorAll<HTMLElement>(
      "[data-machine-file-reference]",
    );
    expect(references).toHaveLength(2);
    expect([...references].map((element) => element.dataset.markdownCopy)).toEqual([
      `<${href}>`,
      `<${href}>`,
    ]);
    for (const element of references) {
      expect(element.textContent).toContain("linux · report #100%.pdf:42");
      expect(element.textContent).toContain("Unknown machine");
      expect(element.textContent).toContain("Not connected");
      expect(element.querySelector("a, img, [draggable=true]")).toBeNull();
    }
    expect(screen.container.textContent).toContain("Report");
    expect(screen.container.querySelector(".chat-markdown-file-link")).toBeNull();
    expect(screen.container.querySelector('a[href^="t3-file:"]')).toBeNull();
    await expect
      .element(screen.getByRole("button", { name: "File picker" }))
      .not.toBeInTheDocument();
    await shown.first().hover();
    expect(openFile).not.toHaveBeenCalled();
  },
);

it("leaves file and pull-request Markdown references as ordinary inert markup", async () => {
  const href = formatMachineFileReference(reference)!;
  const text = `[Report](${href}) and \`${href}\``;
  await using screen = await render(
    <>
      <FileMarkdownPreview
        cwd="/work"
        relativePath="README.md"
        piece={markdownPieces(text, false)[0]!}
        threadRef={threadRef}
        workspaceMutationId={null}
      />
      <PullRequestMarkdown
        text={text}
        cwd="/work"
        environmentId={threadRef.environmentId}
        threadRef={threadRef}
      />
      <ChatMarkdown text={text} cwd="/work" threadRef={threadRef} streamingId="reasoning" />
    </>,
  );
  expect(screen.container.querySelectorAll("[data-machine-file-reference]")).toHaveLength(0);
  expect(screen.container.querySelectorAll('a[href^="t3-file:"]')).toHaveLength(0);
  expect(screen.container.querySelectorAll("code")).toHaveLength(3);
  await expect.element(screen.getByText(href, { exact: true }).first()).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Copy path" })).not.toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
});

it("does not offer a picker for explicit folder references", async () => {
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={{ environmentId: "linux", path: "/work/folder/" }}
      label="Linux"
      connected
      copied={false}
      onCopy={vi.fn()}
      onBrowse={vi.fn()}
    />,
  );
  await expect
    .element(screen.getByText("No preview for this file", { exact: false }))
    .toBeVisible();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
});
