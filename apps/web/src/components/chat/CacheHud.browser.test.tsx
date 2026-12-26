import { EventId, ProviderThreadId, TurnItemId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2CacheHud,
  OrchestrationV2ProviderThread,
} from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { cacheHudQuotaForModel } from "@t3tools/shared/cacheHud";
import type * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import "~/components/ChatView";
import {
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  installFakeEnvironment,
  pushThreadEvent,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { openApp } from "../../../test/openApp";
import { render } from "../../../test/render";
import { CacheHud } from "./CacheHud";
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

const provider = {
  driver: ProviderDriverKind.make("antigravity"),
  usageLimits: {
    checkedAt: "2026-12-03T11:00:00.000Z",
    windows: [
      {
        id: "gemini-5h",
        kind: "session",
        label: "Gemini Models · 5-hour",
        usedPercent: 11,
        resetsAt: "2026-12-03T12:52:00.000Z",
        windowDurationMins: 300,
      },
      {
        id: "3p-5h",
        kind: "session",
        label: "Claude and GPT models · 5-hour",
        usedPercent: 19,
        resetsAt: "2026-12-03T15:57:00.000Z",
        windowDurationMins: 300,
      },
      {
        id: "gemini-weekly",
        kind: "weekly",
        label: "Gemini Models · Weekly",
        usedPercent: 7,
        resetsAt: "2026-12-08T22:00:00.000Z",
      },
      {
        id: "3p-weekly",
        kind: "weekly",
        label: "Claude and GPT models · Weekly",
        usedPercent: 4,
        resetsAt: "2026-12-10T10:00:00.000Z",
      },
    ],
  },
} as const;

function fixture(
  quota: ReturnType<typeof cacheHudQuotaForModel>,
  hud: OrchestrationV2CacheHud | null = null,
) {
  return (
    <div
      data-testid="quota-strip"
      className="w-full bg-background p-3 [--chat-composer-drawer-inset:0px]"
    >
      <CacheHud hud={hud} quota={quota} />
      <div className="relative rounded-2xl border border-border bg-card px-3 py-2 text-sm">
        Ask anything…
      </div>
    </div>
  );
}

it("shows one named quota pool and keeps its limits inside a narrow composer", async () => {
  await page.viewport(320, 400);
  const capture = import.meta.env.VITE_ACTIVE_MODEL_QUOTA_CAPTURE === "1";
  const strip = page.getByTestId("quota-strip");
  using _now = vi.spyOn(Date, "now").mockReturnValue(Date.parse(provider.usageLimits.checkedAt));
  await using screen = await render(fixture({ windows: provider.usageLimits.windows }));
  if (capture) {
    await strip.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/unfiltered.png",
    });
  }

  await screen.rerender(fixture(cacheHudQuotaForModel(provider, "gemini-4-neon")));
  await expect.element(screen.getByText("Gemini", { exact: true })).toBeVisible();
  expect(screen.getByText("81%", { exact: false }).elements()).toHaveLength(0);
  if (capture) {
    await strip.screenshot({ path: "../../../../../.t3/active-model-quota-evidence/gemini.png" });
  }

  await screen.rerender(fixture(cacheHudQuotaForModel(provider, "claude-opus-5-5")));
  await expect.element(screen.getByText("Claude / GPT", { exact: true })).toBeVisible();
  const hud = strip.element().querySelector("[data-composer-cache-hud]")!;
  const bounds = hud.getBoundingClientRect();
  const readings = hud.querySelectorAll("[aria-label]");
  expect(readings).toHaveLength(2);
  for (const reading of readings) {
    const readingBounds = reading.getBoundingClientRect();
    expect(readingBounds.left).toBeGreaterThanOrEqual(bounds.left);
    expect(readingBounds.right).toBeLessThanOrEqual(bounds.right);
  }
  if (capture) {
    await strip.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/claude-gpt.png",
    });
  }
});

it("says the conversation was compacted instead of leaving the strip empty", async () => {
  await page.viewport(760, 400);
  using _now = vi.spyOn(Date, "now").mockReturnValue(Date.parse(provider.usageLimits.checkedAt));
  await using screen = await render(
    fixture(cacheHudQuotaForModel(provider, "gemini-pro-orchestrator-neon"), {
      driver: provider.driver,
      basis: "unknown",
      compactedAt: "2026-12-03T10:59:00.000Z",
      usage: {
        usedTokens: 317_607,
        maxTokens: 1_048_576,
        updatedAt: "2026-12-03T10:45:00.000Z",
      },
    }),
  );
  await expect
    .element(screen.getByText("❄ compacted · was 318k · updates after next reply"))
    .toBeVisible();
  if (import.meta.env.VITE_ACTIVE_MODEL_QUOTA_CAPTURE === "1") {
    await page
      .getByTestId("quota-strip")
      .screenshot({ path: "../../../../../.t3/active-model-quota-evidence/compacted.png" });
  }
});

it("updates the app composer when a Codex compaction arrives without a new count", async () => {
  await page.viewport(1280, 800);
  const thread = threadWithHistory("cache-hud-compaction", 1);
  const run = thread.runs[0]!;
  const driver = ProviderDriverKind.make("codex");
  const providerThread: OrchestrationV2ProviderThread = {
    id: ProviderThreadId.make("cache-hud-provider"),
    driver,
    providerInstanceId: run.providerInstanceId,
    providerSessionId: null,
    appThreadId: thread.id,
    ownerNodeId: null,
    nativeThreadRef: null,
    nativeConversationHeadRef: null,
    status: "idle",
    firstRunOrdinal: 1,
    lastRunOrdinal: 1,
    handoffIds: [],
    forkedFrom: null,
    pendingBackgroundTasks: [],
    contextUsage: { usedTokens: 180_000, maxTokens: 200_000 },
    nativeMetadata: null,
    goal: null,
    createdAt: run.requestedAt,
    updatedAt: run.requestedAt,
  };
  using _environment = installFakeEnvironment([{ ...thread, providerThreads: [providerThread] }], {
    providers: [CODEX_PROVIDER],
  });
  await using _app = await openApp(`/${ENVIRONMENT_ID}/${thread.id}`);
  const hud = page.getByText("180k/200k", { exact: false });
  await expect.element(hud).toBeVisible();
  const capture = import.meta.env.VITE_ACTIVE_MODEL_QUOTA_CAPTURE === "1";
  if (capture) {
    await hud.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/before-compaction.png",
    });
  }

  const compactedAt = DateTime.makeUnsafe("2026-03-17T19:13:28.000Z");
  pushThreadEvent({
    id: EventId.make("cache-hud-compaction-completed"),
    type: "turn-item.updated",
    threadId: thread.id,
    runId: run.id,
    occurredAt: compactedAt,
    payload: {
      ...thread.items[0]!,
      id: TurnItemId.make("cache-hud-compaction"),
      type: "compaction",
      driver,
      providerThreadId: providerThread.id,
      title: "Context compacted",
      ordinal: 2,
      status: "completed",
      completedAt: compactedAt,
      updatedAt: compactedAt,
    },
  });
  const compacted = page.getByText("❄ compacted · was 180k · updates after next reply");
  await expect.element(compacted).toBeVisible();
  if (capture) {
    await compacted.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/after-compaction.png",
    });
  }

  const repliedAt = DateTime.makeUnsafe("2026-03-17T19:14:28.000Z");
  pushThreadEvent({
    id: EventId.make("cache-hud-reply"),
    type: "provider-thread.updated",
    threadId: thread.id,
    occurredAt: repliedAt,
    payload: {
      ...providerThread,
      contextUsage: { usedTokens: 40_000, maxTokens: 200_000 },
      updatedAt: repliedAt,
    },
  });
  await expect.element(page.getByText("40k/200k", { exact: false })).toBeVisible();
  await expect.element(compacted).not.toBeInTheDocument();
});
