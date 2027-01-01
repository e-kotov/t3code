import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import { render } from "../../test/render";
import { CompactUsageControl } from "./CompactUsageControl";
import "../index.css";

const NOW = Date.parse("2026-12-04T16:10:00Z");

function agy(
  displayName: string | null,
  weeklyUsed: number | null,
  key = displayName ?? "agy",
  weeklyReset = "2026-12-08T07:10:00Z",
) {
  return {
    key,
    driver: ProviderDriverKind.make("antigravity"),
    displayName,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: {
      checkedAt: "2026-12-04T16:08:00Z",
      windows: [
        {
          id: "gemini-5h",
          kind: "session",
          label: "Gemini · 5-hour",
          usedPercent: 2,
          resetsAt: "2026-12-04T20:42:00Z",
        },
        ...(weeklyUsed === null
          ? []
          : [
              {
                id: "gemini-weekly",
                kind: "weekly" as const,
                label: "Gemini · Weekly",
                usedPercent: weeklyUsed,
                resetsAt: weeklyReset,
                windowDurationMins: 7 * 24 * 60,
              },
            ]),
      ],
    },
  } satisfies LimitAccount;
}

async function openAntigravity(accounts: readonly LimitAccount[]) {
  const screen = await render(
    <CompactUsageControl
      accounts={accounts}
      drivers={new Set(["antigravity"])}
      now={NOW}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(page.getByRole("button", { name: /^Usage remaining/ }));
  return { screen, agy: page.getByRole("dialog").getByRole("region", { name: "Antigravity" }) };
}

it("splits a pooled window into one bar per account and labels them where they differ", async () => {
  const { screen, agy: column } = await openAntigravity([
    agy("Personal", 88),
    agy("Lab", 16, "Lab", "2026-12-09T22:10:00Z"),
  ]);
  await using _screen = screen;
  await expect.element(column.getByText("Personal", { exact: true })).toBeVisible();
  await expect.element(column.getByText("Lab", { exact: true })).toBeVisible();
  // The header and the weekly row both show the pooled 48%.
  expect(column.getByText("48%", { exact: true }).elements()).toHaveLength(2);
  await expect.element(column.getByRole("img", { name: "Personal: 12% left" })).toBeVisible();
  await expect.element(column.getByRole("img", { name: "Lab: 84% left" })).toBeVisible();
  for (const [name, timeLeft] of [
    ["Personal: 12% left", 52],
    ["Lab: 84% left", 75],
  ] as const) {
    const segment = column.getByRole("img", { name }).element();
    const marker = segment.querySelector(`[data-pace-marker="${timeLeft}"]`)!;
    await expect.element(page.elementLocator(marker)).toBeVisible();
    const { left, width } = marker.getBoundingClientRect();
    const track = segment.getBoundingClientRect();
    expect(left + width / 2 - track.left).toBeCloseTo((track.width * timeLeft) / 100, 0);
  }
  await expect.element(column.getByText("12%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("84%", { exact: true })).toBeVisible();
  // Both agreeing 5-hour rows render countdown + weekday/time, with no combined reset in headers.
  await expect.element(column.getByText("98%", { exact: true }).first()).toBeVisible();
  expect(column.getByText("98%", { exact: true }).elements()).toHaveLength(3);
  expect(column.getByRole("img", { name: "Personal: 98% left" }).elements()).toHaveLength(1);
  expect(column.getByText("↻ 4h 32m", { exact: true }).elements()).toHaveLength(2);
  expect(column.getByText("↻ 3d 15h", { exact: true }).elements()).toHaveLength(1);
  expect(column.getByText("↻ 5d 6h", { exact: true }).elements()).toHaveLength(1);
  expect(column.getByText(/^[A-Za-z]{3}\.?\s+\d{2}:\d{2}/).elements()).toHaveLength(4);
});

it("keeps a single account's plain bar", async () => {
  const { screen, agy: column } = await openAntigravity([agy("Personal", 88)]);
  await using _screen = screen;
  await expect.element(column.getByText("Weekly", { exact: true })).toBeVisible();
  expect(column.getByText("12%", { exact: true }).elements()).toHaveLength(2);
  expect(column.getByRole("img", { name: /% left$/ }).elements()).toHaveLength(0);
  expect(column.getByText(/accounts · pooled/).elements()).toHaveLength(0);
});

it.each([
  { kind: "single-account", peers: [], reset: "2026-12-04T16:10:00Z" },
  { kind: "pooled", peers: [agy("Lab", 16)], reset: "2026-12-04T16:09:00Z" },
])(
  "hides an expired pace mark in a $kind bar until the reset updates",
  async ({ peers, reset }) => {
    const control = (weeklyReset: string) => (
      <CompactUsageControl
        accounts={[agy("Personal", 88, "Personal", weeklyReset), ...peers]}
        drivers={new Set(["antigravity"])}
        now={NOW}
        onOpenFullView={() => {}}
      />
    );
    await using screen = await render(control(reset));
    await userEvent.hover(page.getByRole("button", { name: /^Usage remaining/ }));
    const column = page.getByRole("dialog").getByRole("region", { name: "Antigravity" });
    await expect.element(column.getByText("Weekly", { exact: true })).toBeVisible();
    expect(column.element().querySelectorAll('[data-pace-marker="0"]')).toHaveLength(0);
    expect(column.element().querySelectorAll("[data-pace-marker]")).toHaveLength(peers.length);

    await screen.rerender(control("2026-12-08T07:10:00Z"));
    expect(column.element().querySelectorAll('[data-pace-marker="52"]')).toHaveLength(
      peers.length + 1,
    );
  },
);

it("names only the lowest account once four accounts share a column", async () => {
  const { screen, agy: column } = await openAntigravity([
    agy("Alpha", 10),
    agy("Beta", 20),
    agy("Gamma", 97),
    agy("Delta", 40),
  ]);
  await using _screen = screen;
  await expect.element(column.getByText("4 accounts · pooled", { exact: true })).toBeVisible();
  expect(column.getByRole("img", { name: /: \d+% left$/ }).elements()).toHaveLength(8);
  await expect.element(column.getByText("3%", { exact: true })).toBeVisible();
  expect(column.getByText("90%", { exact: true }).elements()).toHaveLength(0);
});

it("marks an account that does not report a window as unavailable, not empty", async () => {
  const { screen, agy: column } = await openAntigravity([agy("Personal", 88), agy("Lab", null)]);
  await using _screen = screen;
  await expect.element(column.getByRole("img", { name: "Lab: Unavailable" })).toBeVisible();
  await expect.element(column.getByText("Unavailable", { exact: true })).toBeVisible();
  expect(column.getByRole("img", { name: "Lab: 0% left" }).elements()).toHaveLength(0);
  await expect.element(column.getByRole("img", { name: "Personal: 12% left" })).toBeVisible();
});

it("weights pooled Antigravity weekly totals by manual subscription plan override", async () => {
  const { screen, agy: column } = await openAntigravity([
    {
      ...agy("A1", 4, "env:a1", "2026-12-09T14:12:00Z"),
      accentColor: "#345bb2",
      quotaPlan: { preset: "ai-pro" },
    },
    {
      ...agy("A2", 98, "env:a2", "2026-12-08T23:49:00Z"),
      quotaPlan: { preset: "free" },
    },
  ]);
  await using _screen = screen;
  await expect.element(column.getByRole("img", { name: "Account A1" })).toBeVisible();
  await expect.element(column.getByRole("img", { name: "Account A2" })).toBeVisible();
  await expect.element(column.getByText("· AI Pro (5x)", { exact: true })).toBeVisible();
  await expect.element(column.getByText("· Free (1x)", { exact: true })).toBeVisible();
  // Legend + 5-hour pill + weekly pill = 3 occurrences (no duplicated name beside the chip).
  expect(column.getByText("A1", { exact: true }).elements()).toHaveLength(3);
  // (5 * 96% + 1 * 2%) / 6 = 80.33% -> 80% instead of the unweighted 49%.
  expect(column.getByText("80%", { exact: true }).elements()).toHaveLength(2);
  await expect.element(column.getByText("96%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("2%", { exact: true })).toBeVisible();
  const a1Width = column
    .getByRole("img", { name: "A1: 96% left" })
    .element()
    .getBoundingClientRect().width;
  const a2Width = column
    .getByRole("img", { name: "A2: 2% left" })
    .element()
    .getBoundingClientRect().width;
  expect(a1Width).toBeGreaterThan(a2Width * 3);
});

it("keeps weighted Codex bar widths when a missing account has an unknown plan", async () => {
  const makeCodex = (
    name: string,
    windows: LimitAccount["limits"]["windows"],
    plan?: string,
  ): LimitAccount => ({
    key: `codex:${name}`,
    driver: ProviderDriverKind.make("codex"),
    displayName: name,
    email: undefined,
    plan,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-12-04T16:08:00Z", windows },
  });
  await using _screen = await render(
    <CompactUsageControl
      accounts={[
        makeCodex(
          "Pro 200",
          [
            {
              id: "secondary",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 10,
              resetsAt: "2026-12-08T07:10:00Z",
            },
          ],
          "ChatGPT Pro 200 Subscription",
        ),
        makeCodex(
          "Plus",
          [
            {
              id: "secondary",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 90,
              resetsAt: "2026-12-08T07:10:00Z",
            },
          ],
          "ChatGPT Plus Subscription",
        ),
        makeCodex("Unknown", [
          {
            id: "primary",
            kind: "session",
            label: "5h",
            usedPercent: 20,
            resetsAt: "2026-12-04T20:00:00Z",
          },
        ]),
      ]}
      drivers={new Set(["codex"])}
      now={NOW}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(page.getByRole("button", { name: /^Usage remaining/ }));
  const column = page.getByRole("dialog").getByRole("region", { name: "Codex" });
  await expect.element(column.getByText("86%", { exact: true })).toBeVisible();
  const proWidth = column
    .getByRole("img", { name: "Pro 200: 90% left" })
    .element()
    .getBoundingClientRect().width;
  const plusWidth = column
    .getByRole("img", { name: "Plus: 10% left" })
    .element()
    .getBoundingClientRect().width;
  expect(proWidth).toBeGreaterThan(plusWidth * 3);
});

it("keeps the earliest reset visible alongside the lowest account for four accounts", async () => {
  const { screen, agy: column } = await openAntigravity([
    agy("Alpha", 10, "Alpha", "2026-12-04T18:10:00Z"),
    agy("Beta", 20, "Beta", "2026-12-08T07:10:00Z"),
    agy("Gamma", 97, "Gamma", "2026-12-09T22:10:00Z"),
    agy("Delta", 40, "Delta", "2026-12-08T07:10:00Z"),
  ]);
  await using _screen = screen;
  await expect.element(column.getByText("3%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("↻ 5d 6h", { exact: true })).toBeVisible();
  await expect.element(column.getByText("90%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("↻ 2h 0m", { exact: true })).toBeVisible();
  expect(column.getByText("80%", { exact: true }).elements()).toHaveLength(0);
  expect(column.getByText("60%", { exact: true }).elements()).toHaveLength(0);
});

it("shows initials fallback for unnamed accounts in a mixed-name legend", async () => {
  const { screen, agy: column } = await openAntigravity([
    agy("Personal", 88),
    { ...agy(null, 16, "unnamed"), email: "lina@example.org" },
  ]);
  await using _screen = screen;
  await expect.element(column.getByText("Personal", { exact: true })).toBeVisible();
  const dot = column.getByRole("img", { name: "Account LE" });
  await expect.element(dot).toBeVisible();
  const label = dot.element().parentElement!.querySelector("span.truncate")!;
  await expect.element(page.elementLocator(label)).toBeVisible();
  expect(label.textContent).toBe("LE");
});

it("greys a weekly-blocked account's reported session without inflating the compact quota", async () => {
  const personal = agy("A1", 59);
  const blocked = agy("A2", 100, "A2", "2026-12-09T22:10:00Z");
  const { screen, agy: column } = await openAntigravity([
    {
      ...personal,
      quotaPlan: { preset: "ai-ultra" },
      limits: {
        ...personal.limits,
        windows: personal.limits.windows.map((w) =>
          w.kind === "session" ? { ...w, usedPercent: 1 } : w,
        ),
      },
    },
    {
      ...blocked,
      quotaPlan: { preset: "ai-pro" },
      limits: {
        ...blocked.limits,
        windows: blocked.limits.windows.map((w) =>
          w.kind === "session" ? { ...w, usedPercent: 0, resetsAt: undefined } : w,
        ),
      },
    },
  ]);
  await using _screen = screen;
  await expect.element(column.getByText("79%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("100%", { exact: true })).toBeVisible();
  await expect.element(column.getByText("Unavailable", { exact: true })).toBeVisible();
  const greySegment = column.getByRole("img", { name: /A2: 100% left.*Unavailable/ });
  await expect.element(greySegment).toBeVisible();
  expect(greySegment.element().getAttribute("data-quota-blocked")).toBe("true");
  expect(greySegment.element().querySelector("[data-pace-marker]")).toBeNull();
  expect((greySegment.element().firstElementChild as HTMLElement).style.opacity).toBe("0.35");
  await expect
    .element(
      page.getByRole("button", { name: /^Usage remaining/ }).getByText("79%", { exact: true }),
    )
    .toBeVisible();
});

function dependentQuotaPair(weeklyUsed: number, expired = false): LimitAccount[] {
  return [agy("A1", weeklyUsed), agy("A2", 100)].map((account, index) => ({
    ...account,
    quotaPlan: { preset: index === 0 ? "ai-ultra" : "ai-pro" },
    limits: {
      ...account.limits,
      windows: [
        ...account.limits.windows.map((w) =>
          w.kind === "session"
            ? {
                ...w,
                usedPercent: 0,
                resetsAt: index === 0 && expired ? "2026-12-04T16:00:00Z" : undefined,
              }
            : w,
        ),
        { id: "3p-5h", kind: "session", label: "Claude and GPT session", usedPercent: 0 },
        {
          id: "3p-weekly",
          kind: "weekly",
          label: "Claude and GPT weekly",
          usedPercent: 40,
          resetsAt: "2026-12-08T07:10:00Z",
        },
      ],
    },
  }));
}

it("distinguishes a small positive weekly reading from a real exhausted limit in the header and popup", async () => {
  const { screen, agy: column } = await openAntigravity(dependentQuotaPair(99.6));
  await using _screen = screen;
  const header = page.getByRole("button", { name: /^Usage remaining/ });
  await expect.element(header.getByText("80%", { exact: true })).toBeVisible();
  await expect.element(header.getByText("<1%", { exact: true })).toBeVisible();
  const blocked = column.getByRole("img", { name: /A2: 100% left.*Unavailable/ });
  await expect.element(blocked).toBeVisible();
  expect(blocked.element().getAttribute("data-quota-blocked")).toBe("true");
  await expect.element(column.getByRole("img", { name: "A1: <1% left" })).toBeVisible();
});

it("greys both exhausted Gemini short windows including a stale reading while leaving Claude/GPT available", async () => {
  const { screen, agy: column } = await openAntigravity(dependentQuotaPair(100, true));
  await using _screen = screen;
  const header = page.getByRole("button", { name: /^Usage remaining/ });
  const blockedBar = header.element().querySelector('[data-quota-blocked="true"]')!;
  expect(blockedBar.textContent).toContain("0%");
  const stale = column.getByRole("img", { name: /A1: 100% left.*Unavailable.*Outdated/ });
  await expect.element(stale).toBeVisible();
  expect(stale.element().getAttribute("data-quota-stale")).toBe("true");
  expect(stale.element().querySelector("[data-pace-marker]")).toBeNull();
  await expect
    .element(column.getByRole("img", { name: /A2: 100% left.*Unavailable/ }))
    .toBeVisible();
  await expect.element(column.getByRole("img", { name: "A1: 100% left" })).toBeVisible();
  await expect.element(column.getByRole("img", { name: "A2: 100% left" })).toBeVisible();
});
