import { ProviderThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { cacheHudQuotaForModel, focusedCacheHud } from "@t3tools/shared/cacheHud";
import * as DateTime from "effect/DateTime";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { CacheHud } from "./CacheHud";
import "../../index.css";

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

it("labels old Codex usage after compaction and resumes the meter on fresh usage", async () => {
  await page.viewport(760, 400);
  using _now = vi.spyOn(Date, "now").mockReturnValue(Date.parse(provider.usageLimits.checkedAt));
  const providerThreadId = ProviderThreadId.make("codex-thread");
  const projection = {
    thread: {
      activeProviderThreadId: providerThreadId,
      modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5.4" },
    },
    providerThreads: [{ id: providerThreadId, driver: ProviderDriverKind.make("codex") }],
    providerTurns: [
      {
        providerThreadId,
        tokenUsage: {
          usedTokens: 180_000,
          maxTokens: 200_000,
          inputTokens: 170_000,
          cachedInputTokens: 160_000,
          updatedAt: "2026-12-03T10:45:00.000Z",
        },
      },
    ],
    visibleTurnItems: [],
  };
  await using screen = await render(fixture(undefined, focusedCacheHud(null, projection)));
  await expect.element(screen.getByText("180k/200k", { exact: false })).toBeVisible();
  const capture = import.meta.env.VITE_ACTIVE_MODEL_QUOTA_CAPTURE === "1";
  const strip = page.getByTestId("quota-strip");
  if (capture) {
    await strip.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/before-compaction.png",
    });
  }

  const compacted = {
    ...projection,
    visibleTurnItems: [
      {
        item: {
          type: "compaction",
          status: "completed",
          providerThreadId,
          completedAt: DateTime.makeUnsafe("2026-12-03T10:59:00.000Z"),
        },
      },
    ],
  };
  await screen.rerender(fixture(undefined, focusedCacheHud(null, compacted)));
  await expect
    .element(screen.getByText("❄ compacted · was 180k · updates after next reply"))
    .toBeVisible();
  if (capture) {
    await strip.screenshot({
      path: "../../../../../.t3/active-model-quota-evidence/compacted.png",
    });
  }

  const next = {
    ...compacted,
    providerTurns: [
      {
        providerThreadId,
        tokenUsage: {
          usedTokens: 40_000,
          maxTokens: 200_000,
          inputTokens: 35_000,
          cachedInputTokens: 0,
          updatedAt: "2026-12-03T11:00:00.000Z",
        },
      },
    ],
  };
  await screen.rerender(fixture(undefined, focusedCacheHud(null, next)));
  await expect.element(screen.getByText("40k/200k", { exact: false })).toBeVisible();
});
