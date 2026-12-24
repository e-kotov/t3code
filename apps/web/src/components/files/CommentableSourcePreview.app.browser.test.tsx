import { createMemoryHistory } from "@tanstack/react-router";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";
import "../../index.css";

vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);
const file = vi.hoisted(() => ({ relativePath: "", contents: "" }));
vi.mock(import("./projectFilesQueryState"), async (original) => ({
  ...(await original()),
  useProjectFileQuery: () => ({
    data: { ...file, byteLength: file.contents.length, truncated: false },
    error: null,
    isPending: false,
    readError: null,
    isNotFile: false,
    isFile: true,
    changedOnDisk: false,
    isOverwriting: false,
    refresh: () => {},
  }),
}));

/** Opens a file from its link in a chat reply, in the complete client. */
async function openFromChat(relativePath: string, contents: string) {
  Object.assign(file, { relativePath, contents });
  const name = relativePath.split("/").at(-1)!;
  // Each file gets its own thread, so one test's comments stay out of the next.
  const history = threadWithHistory(`external-review-${name.replace(/\W/g, "-")}`, 1);
  const thread = {
    ...history,
    items: history.items.map((item) =>
      item.type === "assistant_message"
        ? { ...item, text: `Open [${name}](${relativePath}).` }
        : item,
    ),
  };
  const environment = installFakeEnvironment([thread]);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  const app = await render(<AppRoot router={router} />, {
    // AppRoot owns the router, as it does in main.tsx.
    router: false,
  });
  await expect.element(page.getByTestId("composer-editor")).toBeVisible();
  await userEvent.click(app.getByRole("link", { name }));
  return {
    app,
    threadRef: { environmentId: ENVIRONMENT_ID, threadId: thread.id },
    async [Symbol.asyncDispose]() {
      await app[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
    },
  };
}

const commentsOn = (threadRef: ScopedThreadRef) =>
  useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [];

it("opens an external review from chat and shows its comment form in the complete client", async () => {
  await using opened = await openFromChat(
    "/outside/review-2.qmd",
    "Second-round review\nThank you for the improvements.\n",
  );
  const { app, threadRef } = opened;
  // Files linked from the chat open in a dialog, outside the app's own container.
  const line = () =>
    document
      .querySelector("[role=dialog] diffs-container")
      ?.shadowRoot?.querySelector<HTMLElement>('[data-column-number="2"]');
  await expect
    .element(app.getByText("Thank you for the improvements.", { exact: true }))
    .toBeVisible();
  await vi.waitFor(() => expect(line()).toBeTruthy());
  await document.fonts.ready;
  if (import.meta.env.VITE_SOURCE_COMMENTS_CAPTURE === "before") {
    await app.locator.screenshot({
      path: "../../../../../.t3/source-comments-evidence/before-client.png",
    });
    return;
  }
  const row = line()!;
  const rect = row.getBoundingClientRect();
  await act(() => {
    const options = {
      bubbles: true,
      composed: true,
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: rect.x + rect.width / 2,
      clientY: rect.y + rect.height / 2,
    };
    row.dispatchEvent(new PointerEvent("pointerdown", options));
    row.dispatchEvent(new PointerEvent("pointerup", options));
  });
  const input = app.getByRole("textbox", { name: "Comment on lines L2" });
  await expect.element(input).toBeVisible();
  await input.fill("Please make this thanks more specific.");
  if (import.meta.env.VITE_SOURCE_COMMENTS_CAPTURE) {
    await app.locator.screenshot({
      path: "../../../../../.t3/source-comments-evidence/after-client.png",
    });
  }
  await userEvent.click(app.getByRole("button", { name: "Comment", exact: true }));
  expect(commentsOn(threadRef)).toMatchObject([
    { filePath: "/outside/review-2.qmd", text: "Please make this thanks more specific." },
  ]);
  // The comment is in the composer, which the dialog covered.
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
});

it("comments on rendered Markdown opened from the chat", async () => {
  // A triple click selects up to the next paragraph, so the file needs one.
  await using opened = await openFromChat(
    "/outside/guide.md",
    "# Guide\n\nClarify the limit.\n\nThen ship it.\n",
  );
  const phrase = page.getByRole("dialog").getByText("Clarify the limit.", { exact: true });
  await expect.element(phrase).toBeVisible();
  await userEvent.tripleClick(phrase);
  await userEvent.click(page.getByRole("button", { name: "Add a comment" }));
  // The form is drawn over the dialog; typing in it must neither close nor lose the file.
  const input = page.getByRole("textbox", { name: /^Comment on lines/ });
  await expect.element(input).toBeVisible();
  await userEvent.click(input);
  await userEvent.keyboard("Which limit?");
  await expect.element(input).toHaveValue("Which limit?");
  await expect.element(phrase).toBeVisible();
  await userEvent.click(page.getByRole("button", { name: "Comment", exact: true }));
  expect(commentsOn(opened.threadRef)).toMatchObject([
    { filePath: "/outside/guide.md", text: "Which limit?" },
  ]);
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
});
