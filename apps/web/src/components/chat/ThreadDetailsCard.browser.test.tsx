import { StrictMode } from "react";
import { EnvironmentId, NodeId, PlanId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { act, render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import { PopoverCreateHandle } from "../ui/popover";
import { Button } from "../ui/button";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ChatCanvasContext } from "./ChatCanvasContext";
import { resolveChatCanvasLayout } from "./chatCanvasLayout";
import { ThreadDetailsCard } from "./ThreadDetailsCard";
import { ThreadDetailsTasks } from "./ThreadDetailsTasks";
import { shouldTypeToFocusComposer } from "./composerFocusRedirect";
import "~/index.css";

it("keeps hovered icon controls unpromoted while text buttons retain their press hint", async () => {
  await using screen = await render(
    <div style={{ zoom: 1.25, display: "flex", gap: 16 }}>
      <Button size="icon" aria-label="Toolbar icon">
        <span>+</span>
      </Button>
      <Button>Text action</Button>
      <ThreadDetailsControl part="icon" aria-label="Details icon">
        <span>+</span>
      </ThreadDetailsControl>
      <ThreadDetailsControl part="secondary" aria-label="Details secondary">
        <span>+</span>
      </ThreadDetailsControl>
      <ThreadDetailsControl part="primary">Details action</ThreadDetailsControl>
      <Button aria-haspopup="menu">Popup action</Button>
    </div>,
  );
  for (const [name, expected] of [
    ["Toolbar icon", "auto"],
    ["Text action", "scale"],
    ["Details icon", "auto"],
    ["Details secondary", "auto"],
    ["Details action", "scale"],
    ["Popup action", "auto"],
  ] as const) {
    const control = screen.getByRole("button", { name });
    await userEvent.hover(control);
    await vi.waitFor(() => {
      expect(getComputedStyle(control.element()).willChange).toBe(expected);
    });
  }
});

vi.mock(import("~/state/query"), async (original) => ({
  ...(await original()),
  useEnvironmentQuery: () => ({ data: null, error: null }) as never,
}));
const threadB: ScopedThreadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread-b"),
};
const container = { width: 1200, height: 800 };
const placement = { x: 908, y: 0, right: 12, width: 280, height: 400 } as const;

function setup() {
  useRightPanelStore.setState({ threadPanelVisibilityByThreadKey: {} });
  const anchor = document.createElement("div");
  document.body.append(anchor);
  return {
    anchor: { current: anchor },
    handle: PopoverCreateHandle(),
    [Symbol.dispose]: () => anchor.remove(),
  };
}

function Card({
  threadRef,
  inline,
  fixture,
  rows = 1,
  automationRows = 0,
  serverOverflowRows = 0,
  issueListRows = 0,
}: {
  threadRef: ScopedThreadRef;
  inline: boolean;
  fixture: ReturnType<typeof setup>;
  /** Rows of 100px shown at full density. Compact always takes 50px. */
  rows?: number;
  /** Rows of 100px in an automations list shown at full density. */
  automationRows?: number;
  /** Rows of 100px that expanded server lists add, which density ignores. */
  serverOverflowRows?: number;
  /** Rows of 100px that expanded linked issues add, which density ignores. */
  issueListRows?: number;
}) {
  return (
    // The web root renders in StrictMode, which re-runs ref callbacks on every mount.
    <StrictMode>
      <ChatCanvasContext
        value={{
          container,
          lane: { padding: 48, minChatWidth: 640 },
          layout: resolveChatCanvasLayout({ container, preview: null }),
          previewKey: null,
          measureDetailsCard: () => {},
          detailsCardTopInset: 0,
          preferredDetailsCard: placement,
          detailsCardPlacement: inline ? placement : null,
        }}
      >
        <ThreadDetailsCard
          threadRef={threadRef}
          anchor={fixture.anchor}
          handle={fixture.handle}
          contentKey={String(rows)}
        >
          {(density) => (
            <>
              <p style={{ height: density === "full" ? rows * 100 : 50 }}>
                Details for {threadRef.threadId}
              </p>
              <button type="button" aria-roledescription="sortable" aria-pressed="false">
                Grip
              </button>
              {density === "full" && automationRows > 0 ? (
                <section data-thread-automations-panel style={{ height: automationRows * 100 }} />
              ) : null}
              {density === "full" && serverOverflowRows > 0 ? (
                <div
                  data-thread-details-server-overflow
                  style={{ height: serverOverflowRows * 100 }}
                />
              ) : null}
              {issueListRows > 0 ? (
                <div data-thread-details-issue-list style={{ height: issueListRows * 100 }} />
              ) : null}
            </>
          )}
        </ThreadDetailsCard>
      </ChatCanvasContext>
    </StrictMode>
  );
}

it("reopens after a normal close", async () => {
  using fixture = setup();
  await using _screen = await render(<Card threadRef={threadB} inline={false} fixture={fixture} />);
  const setOpen = (open: boolean) =>
    act(() => useRightPanelStore.getState().setThreadPanelOpen(threadB, "popover", open));
  await setOpen(true);
  await expect.element(page.getByText("Details for thread-b")).toBeVisible();
  await setOpen(false);
  await expect.element(page.getByText("Details for thread-b")).not.toBeInTheDocument();
  await setOpen(true);
  await expect.element(page.getByText("Details for thread-b")).toBeVisible();
});

it("pages expanded agent tasks with Space instead of redirecting text to the composer", async () => {
  const typed: string[] = [];
  const redirect = (event: KeyboardEvent) => {
    if (!shouldTypeToFocusComposer(event)) return;
    event.preventDefault();
    typed.push(event.key);
  };
  await using screen = await render(
    <ThreadDetailsTasks
      compact={false}
      plan={{
        id: PlanId.make("todo-plan"),
        threadId: threadB.threadId,
        runId: null,
        nodeId: NodeId.make("todo-node"),
        kind: "todo_list",
        status: "active",
        steps: Array.from({ length: 30 }, (_, i) => ({
          id: String(i),
          text: `Task ${i + 1}`,
          status: "pending" as const,
        })),
      }}
    />,
  );
  await screen.getByRole("button", { name: /Expand tasks/ }).click();
  window.addEventListener("keydown", redirect, true);
  using _redirect = {
    [Symbol.dispose]: () => window.removeEventListener("keydown", redirect, true),
  };
  const scroller = screen.container.querySelector<HTMLElement>("[data-thread-details-task-list]")!;
  await vi.waitFor(() => expect(scroller.querySelectorAll("li")).toHaveLength(30));
  await userEvent.keyboard("{Tab}");
  expect(document.activeElement).toBe(scroller);
  await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
  expect(document.activeElement?.getAttribute("aria-expanded")).toBe("true");
  await userEvent.click(screen.getByText(/Task 1$/));
  expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
  expect(scroller.contains(document.activeElement)).toBe(true);
  const settled = new Promise<void>((resolve) =>
    scroller.addEventListener("scrollend", () => resolve(), { once: true }),
  );
  await userEvent.keyboard(" ");
  expect(typed).toEqual([]);
  await vi.waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0));
  await settled;
  const paged = scroller.scrollTop;
  expect(paged).toBeGreaterThan(0);
  await userEvent.keyboard("{Shift>} {/Shift}");
  await vi.waitFor(() => expect(scroller.scrollTop).toBeLessThan(paged));
  await userEvent.keyboard("a");
  expect(typed).toEqual(["a"]);
  await screen.getByRole("button", { name: /Collapse tasks/ }).click();
  await vi.waitFor(() => expect(scroller.hasAttribute("tabindex")).toBe(false));
});
