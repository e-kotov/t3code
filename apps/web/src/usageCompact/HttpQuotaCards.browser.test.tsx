import { UsageLimitSourceId } from "@t3tools/contracts/usageLimitSourceId";
import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { act, render } from "../../test/render";
import {
  __setClientSettingsForTests,
  getClientSettings,
  persistClientSettingsPatch,
} from "../hooks/useSettings";
import { HttpQuotaCards } from "./HttpQuotaCards";
import type { CompactHttpQuotaSource } from "./usageCompact";
// Layout assertions below need the app styles; without them nothing truncates.
import "../index.css";

const NOW = Date.parse("2026-11-13T16:00:00Z");

type QuotaAccounts = NonNullable<CompactHttpQuotaSource["quotaAccounts"]>;

function source(quotaAccounts: QuotaAccounts): CompactHttpQuotaSource {
  return {
    id: UsageLimitSourceId.make("lab-quota"),
    key: "hub:lab-quota",
    kind: "http",
    label: "Lab quota",
    checkedAt: new Date(NOW).toISOString(),
    accounts: [],
    quotaAccounts,
  };
}

function inside(inner: Element, outer: Element) {
  const a = inner.getBoundingClientRect();
  const b = outer.getBoundingClientRect();
  return a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
}

it("keeps account names beside pool titles and shows accounts without windows", async () => {
  const day = (usedPercent: number) => ({
    id: "api-day",
    kind: "other" as const,
    label: "API · Day (1517/1600)",
    usedPercent,
  });
  await using screen = await render(
    <HttpQuotaCards
      sources={[
        source([
          { id: "team-a", label: "Team A", windows: [day(5)] },
          { id: "team-b", label: "Team B", windows: [day(40)] },
          { id: "team-c", label: "Team C", windows: [] },
        ]),
      ]}
      now={NOW}
    />,
  );
  const region = screen.getByRole("region", { name: "Lab quota" });
  for (const name of ["Team A", "Team B", "Team C"]) {
    await expect.element(region.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  expect(region.getByText("API", { exact: true }).elements()).toHaveLength(2);
  await expect.element(region.getByText("No limits reported.", { exact: true })).toBeVisible();
});

it("shows full quota labels and reset text in a narrow window", async () => {
  await page.viewport(320, 800);
  const label = "Day (1517/1600) for the shared_department_inference_pool_with_a_long_name";
  await using screen = await render(
    <HttpQuotaCards
      sources={[
        source([
          {
            id: "team-a",
            label: "Team A",
            windows: [
              {
                id: "day",
                kind: "other",
                label,
                usedPercent: 5,
                resetsAt: new Date(NOW + 30_000).toISOString(),
              },
            ],
          },
        ]),
      ]}
      now={NOW}
    />,
  );
  const text = screen.getByText(label, { exact: true });
  await expect.element(text).toBeVisible();
  const labelElement = text.element() as HTMLElement;
  expect(labelElement.scrollWidth, "HTTP_QUOTA_CARD_LABEL_CLIPPED").toBeLessThanOrEqual(
    labelElement.clientWidth,
  );
  const reset = screen.getByText("Resets momentarily", { exact: true }).element() as HTMLElement;
  expect(reset.scrollWidth, "HTTP_QUOTA_CARD_RESET_CLIPPED").toBeLessThanOrEqual(reset.clientWidth);
  const bar = reset.closest(".overflow-hidden")!;
  expect(inside(reset, bar), "HTTP_QUOTA_CARD_RESET_OUTSIDE_BAR").toBe(true);
});

it("updates both the text and bar width when the usage display setting changes", async () => {
  const previous = getClientSettings();
  using cleanup = new DisposableStack();
  cleanup.defer(() => __setClientSettingsForTests(previous));
  __setClientSettingsForTests({ ...previous, usageLimitsShowUsed: false });

  await using screen = await render(
    <HttpQuotaCards
      sources={[
        source([
          {
            id: "team-a",
            label: "Team A",
            windows: [{ id: "api-day", kind: "other", label: "API · Day", usedPercent: 20 }],
          },
        ]),
      ]}
      now={NOW}
    />,
  );
  const region = screen.getByRole("region", { name: "Lab quota" });
  await expect.element(region.getByText("left", { exact: true })).toBeVisible();
  expect(region.getByText("80%", { exact: true }).elements()).toHaveLength(2);
  const fill = region.element().querySelector<HTMLElement>("[aria-hidden][style*='width']");
  expect(fill?.style.width).toBe("80%");

  await act(() => persistClientSettingsPatch({ usageLimitsShowUsed: true }, async () => {}));
  await expect.element(region.getByText("used", { exact: true })).toBeVisible();
  expect(region.getByText("20%", { exact: true }).elements()).toHaveLength(2);
  expect(fill?.style.width).toBe("20%");
});

it.each([100, 99.6, 1])(
  "greys an expired hour only for a genuinely exhausted day (%s used)",
  async (usedPercent) => {
    const previous = getClientSettings();
    using cleanup = new DisposableStack();
    cleanup.defer(() => __setClientSettingsForTests(previous));
    __setClientSettingsForTests({ ...previous, usageLimitsShowUsed: false });
    await using screen = await render(
      <HttpQuotaCards
        sources={[
          source([
            {
              id: "saia",
              label: "SAIA",
              windows: [
                {
                  id: "hour",
                  kind: "other",
                  label: "Hour",
                  usedPercent: 0,
                  resetsAt: new Date(NOW - 60_000).toISOString(),
                },
                {
                  id: "day",
                  kind: "other",
                  label: "Day",
                  usedPercent,
                  resetsAt: new Date(NOW + 86_400_000).toISOString(),
                },
              ],
            },
          ]),
        ]}
        now={NOW}
      />,
    );
    const region = screen.getByRole("region", { name: "Lab quota" });
    const blocked = region.element().querySelector('[data-quota-blocked="true"]');
    if (usedPercent === 100) {
      expect(blocked?.getAttribute("data-quota-stale")).toBe("true");
      expect(blocked?.textContent).toContain("100%");
      expect(blocked?.textContent).toContain("Unavailable · Day · Outdated");
      await expect.element(region.getByText("0%", { exact: true }).first()).toBeVisible();
    } else {
      expect(blocked).toBeNull();
      await expect
        .element(region.getByText(usedPercent === 99.6 ? "<1%" : "99%", { exact: true }).first())
        .toBeVisible();
      await expect.element(region.getByText("100%", { exact: true }).first()).toBeVisible();
    }
  },
);
