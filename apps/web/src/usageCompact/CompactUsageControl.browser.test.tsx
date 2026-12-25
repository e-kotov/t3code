import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import { act, render } from "../../test/render";
import { CompactUsageControl } from "./CompactUsageControl";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { UsageLimitSourceId } from "@t3tools/contracts/usageLimitSourceId";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import { compactUsageReport } from "./usageCompactReport";
// Layout assertions below need the app styles; without them nothing truncates.
import "../index.css";

const trigger = () => page.getByRole("button", { name: /^Usage remaining/ });
const details = () => page.getByText("Quota remaining", { exact: true });

function renderControl(openFull: () => void) {
  return render(<CompactUsageControl accounts={[]} onOpenFullView={openFull} />);
}

function account(
  driver: string,
  windows: LimitAccount["limits"]["windows"],
  key = driver,
): LimitAccount {
  return {
    key,
    driver: ProviderDriverKind.make(driver),
    displayName: null,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-10-26T12:00:00Z", windows },
  };
}

it("shows quota details on hover without opening the full usage page", async () => {
  const openFull = vi.fn();
  await using _screen = await renderControl(openFull);
  await userEvent.hover(trigger());
  await expect.element(details()).toBeVisible();
  await userEvent.hover(details());
  await expect.element(details()).toBeVisible();
  await commands.resetPointer();
  await expect.element(details()).not.toBeInTheDocument();
  expect(openFull).not.toHaveBeenCalled();
});

it("opens the full usage page on the first click", async () => {
  const openFull = vi.fn();
  await using _screen = await renderControl(openFull);
  await userEvent.click(trigger());
  expect(openFull).toHaveBeenCalledOnce();
});

it("keeps composer focus on hover and opens the full page after reading details", async () => {
  const openFull = vi.fn();
  await using screen = await render(
    <>
      <CompactUsageControl accounts={[]} onOpenFullView={openFull} />
      <input aria-label="Composer" />
    </>,
  );
  const composer = screen.getByRole("textbox", { name: "Composer" });
  await userEvent.click(composer);
  await userEvent.hover(trigger());
  await expect.element(details()).toBeVisible();
  await expect.element(composer).toHaveFocus();
  await userEvent.click(trigger());
  expect(openFull).toHaveBeenCalledOnce();
});

it("keeps details open when focus enters the popup and dismisses on outside focus", async () => {
  const openFull = vi.fn();
  await page.viewport(1280, 800);
  await using screen = await render(
    <>
      <CompactUsageControl accounts={[]} onOpenFullView={openFull} />
      <input aria-label="Composer" style={{ position: "fixed", bottom: 0, right: 0 }} />
    </>,
  );
  await userEvent.tab();
  await expect.element(details()).toBeVisible();
  const popup = page.getByRole("dialog");
  await act(async () => (popup.element() as HTMLElement).focus());
  await expect.element(popup).toHaveFocus();
  await expect.element(details()).toBeVisible();
  await userEvent.click(screen.getByRole("textbox", { name: "Composer" }));
  await expect.element(details()).not.toBeInTheDocument();
  expect(openFull).not.toHaveBeenCalled();
});

it("shows details on keyboard focus and opens the full page with Enter", async () => {
  const openFull = vi.fn();
  await using _screen = await renderControl(openFull);
  await userEvent.tab();
  await expect.element(details()).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.element(details()).not.toBeInTheDocument();
  expect(openFull).not.toHaveBeenCalled();
  await userEvent.keyboard("{Enter}");
  expect(openFull).toHaveBeenCalledOnce();
});

it("opens the full usage page with Space", async () => {
  const openFull = vi.fn();
  await using _screen = await renderControl(openFull);
  await userEvent.tab();
  await expect.element(details()).toBeVisible();
  await userEvent.keyboard(" ");
  expect(openFull).toHaveBeenCalledOnce();
});

it("explains verified quota access when session sign-in is unconfirmed", async () => {
  const notice = "Antigravity quota access verified; session sign-in is not yet confirmed.";
  await using _screen = await render(
    <CompactUsageControl
      accounts={[
        account("antigravity", [
          { id: "gemini-pro", kind: "weekly", label: "Gemini Pro · Weekly", usedPercent: 25 },
        ]),
      ]}
      drivers={new Set(["antigravity"])}
      authNotices={[notice]}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(trigger());
  await expect.element(page.getByText(notice, { exact: true })).toBeVisible();
  await expect.element(page.getByText("75%", { exact: true }).first()).toBeVisible();
});

it("shows every reported window of all harnesses in one shared popup", async () => {
  const accounts = [
    account("codex", [
      { id: "primary", kind: "session", label: "5h", usedPercent: 65 },
      { id: "secondary", kind: "weekly", label: "Week", usedPercent: 32 },
    ]),
    account("claudeAgent", [
      { id: "five_hour", kind: "session", label: "Session", usedPercent: 67 },
      { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 39 },
      { id: "seven_day_opus", kind: "weekly", label: "Weekly Opus", usedPercent: 52 },
      { id: "monthly_spend", kind: "monthly", label: "Monthly spend", usedPercent: 17 },
    ]),
    account("antigravity", [
      { id: "gemini-5h", kind: "session", label: "Gemini · 5-hour", usedPercent: 0 },
      { id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 12 },
      {
        id: "gemini-argon-wtu-weekly",
        kind: "weekly",
        label: "Gemini 4 Argon · Weekly",
        usedPercent: 99,
      },
      {
        id: "3p-weekly",
        kind: "weekly",
        label: "Claude & GPT (shared) · Weekly",
        usedPercent: 26,
      },
    ]),
  ];
  await using _screen = await render(
    <CompactUsageControl
      accounts={accounts}
      drivers={new Set(["codex", "claudeAgent", "antigravity"])}
      disconnected={["Phone", "GWDG"]}
      onOpenFullView={() => {}}
    />,
  );
  await expect
    .element(
      page.getByRole("button", {
        name: "Usage remaining: Codex 35%, Claude 33%, Antigravity 88%. Phone and GWDG are not connected. Open full usage",
      }),
    )
    .toBeVisible();
  await userEvent.hover(trigger());
  const popup = page.getByRole("dialog");
  await expect.element(popup).toBeVisible();
  await expect
    .element(
      popup.getByText("Phone and GWDG are not connected; their values may be out of date.", {
        exact: true,
      }),
    )
    .toBeVisible();
  const codex = popup.getByRole("region", { name: "Codex" });
  await expect.element(codex.getByText("5h", { exact: true })).toBeVisible();
  await expect.element(codex.getByText("Week", { exact: true })).toBeVisible();
  const claude = popup.getByRole("region", { name: "Claude" });
  for (const label of ["Session", "Weekly", "Weekly Opus", "Monthly spend"]) {
    await expect.element(claude.getByText(label, { exact: true })).toBeVisible();
  }
  await expect.element(claude.getByText("83%", { exact: true })).toBeVisible();
  const agy = popup.getByRole("region", { name: "Antigravity" });
  await expect.element(agy.getByText("Gemini", { exact: true })).toBeVisible();
  await expect.element(agy.getByText("Gemini 4 Argon", { exact: true })).toBeVisible();
  await expect.element(agy.getByText("1%", { exact: true }).last()).toBeVisible();
  await expect.element(agy.getByText("Claude & GPT (shared)", { exact: true })).toBeVisible();
  await expect.element(agy.getByText("5-hour", { exact: true })).toBeVisible();
});

it("keeps an authenticated harness without readable limits as unknown", async () => {
  await using _screen = await render(
    <CompactUsageControl
      accounts={[account("codex", [{ id: "s", kind: "session", label: "5h", usedPercent: 20 }])]}
      drivers={new Set(["codex", "claudeAgent"])}
      onOpenFullView={() => {}}
    />,
  );
  await expect
    .element(
      page.getByRole("button", {
        name: "Usage remaining: Codex 80%, Claude ?. Open full usage",
      }),
    )
    .toBeVisible();
  await userEvent.hover(trigger());
  await expect
    .element(
      page.getByRole("region", { name: "Claude" }).getByText("Limits unavailable", { exact: true }),
    )
    .toBeVisible();
  await expect.element(page.getByRole("region", { name: "Antigravity" })).not.toBeInTheDocument();
});

it("marks readable quotas partial when a connected source fails", async () => {
  const report = compactUsageReport(
    new Map([
      [
        EnvironmentId.make("test"),
        {
          entry: { target: { label: "Test" } },
          serverConfig: {
            providers: [],
            usageLimitSources: [
              {
                id: UsageLimitSourceId.make("proxy"),
                kind: "cliproxy",
                label: "CLI Proxy",
                checkedAt: "2026-10-26T12:00:00Z",
                error: "Source probe failed",
                accounts: [
                  {
                    id: "good",
                    driver: ProviderDriverKind.make("codex"),
                    usageLimits: {
                      checkedAt: "2026-10-26T12:00:00Z",
                      windows: [{ id: "session", kind: "session", label: "5h", usedPercent: 0 }],
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    ]),
  );
  await using _screen = await render(<CompactUsageControl {...report} onOpenFullView={() => {}} />);
  await userEvent.hover(
    page.getByRole("button", {
      name: "Usage remaining: Codex 100%. Partial report. Open full usage",
    }),
  );
  await expect
    .element(page.getByRole("region", { name: "Codex" }).getByText("5h", { exact: true }))
    .toBeVisible();
  await expect
    .element(
      page.getByText("Partial report. Some account limits are unavailable.", { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(page.getByText("CLI Proxy: Source probe failed", { exact: true }))
    .toBeVisible();
});

it("renders inline percentages beside bars and switches quota based on activeModel and activeDriver", async () => {
  const accounts = [
    account("antigravity", [
      { id: "gemini-5h", kind: "session", label: "Gemini · 5-hour", usedPercent: 10 },
      { id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 20 },
      {
        id: "gemini-argon-wtu-weekly",
        kind: "weekly",
        label: "Gemini 4 Argon · Weekly",
        usedPercent: 99,
      },
    ]),
  ];

  // Default: primary Gemini (5h at 90%, w at 80%)
  const { unmount } = await render(
    <CompactUsageControl
      accounts={accounts}
      drivers={new Set(["antigravity"])}
      onOpenFullView={() => {}}
    />,
  );
  await expect
    .element(
      page.getByRole("button", { name: "Usage remaining: Antigravity 80%. Open full usage" }),
    )
    .toBeVisible();
  await expect.element(page.getByText("90%", { exact: true })).toBeVisible();
  await expect.element(page.getByText("80%", { exact: true })).toBeVisible();
  await unmount();

  // Active Argon model with Antigravity driver: switches to Argon (1%)
  await using _screen2 = await render(
    <CompactUsageControl
      accounts={accounts}
      drivers={new Set(["antigravity"])}
      activeModel="gemini-4-argon"
      activeDriver="antigravity"
      onOpenFullView={() => {}}
    />,
  );
  await expect
    .element(page.getByRole("button", { name: "Usage remaining: Antigravity 1%. Open full usage" }))
    .toBeVisible();
  await expect.element(page.getByText("1%", { exact: true })).toBeVisible();
});

it("does not show quota details on hover or focus when popup is disabled", async () => {
  const openFull = vi.fn();
  await using _screen = await render(
    <CompactUsageControl
      accounts={[account("codex", [{ id: "5h", kind: "session", label: "5h", usedPercent: 10 }])]}
      popupEnabled={false}
      hoverDelayMs={0}
      onOpenFullView={openFull}
    />,
  );
  await userEvent.hover(trigger());
  await expect.element(details()).not.toBeInTheDocument();

  await userEvent.tab();
  await expect.element(details()).not.toBeInTheDocument();

  // Clicking still opens full usage view
  await userEvent.click(trigger());
  expect(openFull).toHaveBeenCalledOnce();
});

it("supports custom hover delay prop", async () => {
  await using _screen = await render(
    <CompactUsageControl
      accounts={[account("codex", [{ id: "5h", kind: "session", label: "5h", usedPercent: 10 }])]}
      popupEnabled={true}
      hoverDelayMs={0}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(trigger());
  await expect.element(details()).toBeVisible();
});

it("renders HTTP quota sources with compact counts in the widest quota popup", async () => {
  const report = compactUsageReport(
    new Map([
      [
        EnvironmentId.make("hub"),
        {
          entry: { target: { label: "hub" } },
          serverConfig: {
            providers: [],
            usageLimitSources: [
              {
                id: UsageLimitSourceId.make("saia"),
                kind: "http",
                label: "SAIA",
                checkedAt: "2026-10-26T12:00:00Z",
                accounts: [],
                quotaAccounts: [
                  {
                    id: "saia",
                    label: "SAIA",
                    windows: [
                      {
                        id: "day",
                        kind: "other",
                        label: "Day (1200/1600)",
                        usedPercent: 25,
                      },
                      {
                        id: "month",
                        kind: "monthly",
                        label: "Month (5057/6000)",
                        usedPercent: 16,
                      },
                      {
                        id: "pool-a-day",
                        kind: "other",
                        label: "Pool A · Day (600/800)",
                        usedPercent: 25,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    ]),
  );
  await page.viewport(1280, 800);
  await using _screen = await render(
    <CompactUsageControl
      {...report}
      // Three subscriptions beside the source give the popup its narrowest, four-column layout.
      accounts={["codex", "claudeAgent", "antigravity"].map((driver) =>
        account(driver, [{ id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 50 }]),
      )}
      drivers={undefined}
      onOpenFullView={() => {}}
    />,
  );
  await expect
    .element(
      page.getByRole("button", {
        name: "Usage remaining: Codex 50%, Claude 50%, Antigravity 50%, SAIA 75%. Open full usage",
      }),
    )
    .toBeVisible();
  await userEvent.hover(trigger());
  const popup = page.getByRole("dialog");
  await expect.element(popup).toBeVisible();
  const saia = popup.getByRole("region", { name: "SAIA" });
  await expect.element(saia.getByText("Day (1.2k/1.6k)", { exact: true })).toBeVisible();
  await expect.element(saia.getByText("Pool A", { exact: true })).toBeVisible();
  await expect.element(saia.getByText("Day (600/800)", { exact: true })).toBeVisible();
  const month = saia.getByText("Month (5.1k/6k)", { exact: true });
  await expect.element(month).toBeVisible();
  const label = month.element() as HTMLElement;
  expect(label.scrollWidth, "HTTP_QUOTA_LABEL_CLIPPED").toBeLessThanOrEqual(label.clientWidth);
});

it.each([
  {
    layout: "four sections in a narrow window",
    width: 680,
    drivers: ["codex", "claudeAgent", "antigravity"],
  },
  { layout: "three sections", width: 1280, drivers: ["codex", "claudeAgent"] },
])("keeps quota pool counts readable with $layout", async ({ width, drivers }) => {
  const quotaWindow = (id: string, label: string, usedPercent: number) => ({
    id,
    kind: "other" as const,
    label,
    usedPercent,
  });
  const report = compactUsageReport(
    new Map([
      [
        EnvironmentId.make("hub"),
        {
          entry: { target: { label: "hub" } },
          serverConfig: {
            providers: [],
            usageLimitSources: [
              {
                id: UsageLimitSourceId.make("saia"),
                kind: "http",
                label: "SAIA",
                checkedAt: "2026-10-26T12:00:00Z",
                accounts: [],
                quotaAccounts: [
                  {
                    id: "saia",
                    label: "SAIA",
                    windows: [
                      quotaWindow("day", "Day (1517/1600)", 5),
                      quotaWindow("month", "Month (5057/6000)", 16),
                      quotaWindow("pool-a-hour", "Pool A · Hour (366/400)", 9),
                      quotaWindow("pool-b-day", "Pool B · Day (758/800)", 5),
                      quotaWindow("pool-b-month", "Pool B · Month (2528/3000)", 16),
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    ]),
  );
  await page.viewport(width, 800);
  await using _screen = await render(
    <CompactUsageControl
      {...report}
      accounts={drivers.map((driver) =>
        account(driver, [{ id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 50 }]),
      )}
      drivers={undefined}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(trigger());
  const saia = page.getByRole("dialog").getByRole("region", { name: "SAIA" });
  await expect.element(saia.getByText("Pool B", { exact: true })).toBeVisible();
  for (const text of [
    "Day (1.5k/1.6k)",
    "Month (5.1k/6k)",
    "Hour (366/400)",
    "Day (758/800)",
    "Month (2.5k/3k)",
  ]) {
    const label = saia.getByText(text, { exact: true });
    await expect.element(label).toBeVisible();
    const element = label.element() as HTMLElement;
    expect(element.scrollWidth, `HTTP_QUOTA_NARROW_CLIPPED ${text}`).toBeLessThanOrEqual(
      element.clientWidth,
    );
  }
});

it("gives pooled columns extra width at 768px and shows countdown plus weekday/time everywhere", async () => {
  const now = Date.parse("2026-12-25T20:18:00Z");
  const report = compactUsageReport(
    new Map([
      [
        EnvironmentId.make("hub"),
        {
          entry: { target: { label: "hub" } },
          serverConfig: {
            providers: [],
            usageLimitSources: [
              {
                id: UsageLimitSourceId.make("saia"),
                kind: "http",
                label: "SAIA",
                checkedAt: "2026-12-25T20:15:00Z",
                accounts: [],
                quotaAccounts: [
                  {
                    id: "saia",
                    label: "SAIA",
                    windows: [
                      {
                        id: "day",
                        kind: "other",
                        label: "Day (669/800)",
                        usedPercent: 16,
                        resetsAt: "2026-12-25T23:00:00Z",
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    ]),
  );
  const accounts: LimitAccount[] = [
    account("codex", [
      {
        id: "weekly",
        kind: "weekly",
        label: "Weekly",
        usedPercent: 100,
        resetsAt: "2026-12-26T22:18:00Z",
        windowDurationMins: 7 * 24 * 60,
      },
    ]),
    account("claudeAgent", [
      {
        id: "weekly",
        kind: "weekly",
        label: "Weekly",
        usedPercent: 31,
        resetsAt: "2026-12-31T17:18:00Z",
        windowDurationMins: 7 * 24 * 60,
      },
    ]),
    {
      ...account(
        "antigravity",
        [
          {
            id: "gemini-5h",
            kind: "session",
            label: "Session",
            usedPercent: 22,
            resetsAt: "2026-12-25T22:49:00Z",
            windowDurationMins: 300,
          },
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 48,
            resetsAt: "2026-12-27T08:15:00Z",
            windowDurationMins: 7 * 24 * 60,
          },
          {
            id: "3p-5h",
            kind: "session",
            label: "Claude and GPT session",
            usedPercent: 21,
            resetsAt: "2026-12-25T21:41:00Z",
            windowDurationMins: 300,
          },
          {
            id: "3p-weekly",
            kind: "weekly",
            label: "Claude and GPT weekly",
            usedPercent: 47,
            resetsAt: "2026-12-27T14:36:00Z",
            windowDurationMins: 7 * 24 * 60,
          },
        ],
        "agy-a1",
      ),
      displayName: "A1",
      accentColor: "#345bb2",
      quotaPlan: { preset: "ai-pro" },
    },
    {
      ...account(
        "antigravity",
        [
          {
            id: "gemini-5h",
            kind: "session",
            label: "Session",
            usedPercent: 1,
            resetsAt: "2026-12-26T01:04:00Z",
            windowDurationMins: 300,
          },
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 53,
            resetsAt: "2026-12-26T22:18:00Z",
            windowDurationMins: 7 * 24 * 60,
          },
          {
            id: "3p-5h",
            kind: "session",
            label: "Claude and GPT session",
            usedPercent: 0,
            windowDurationMins: 300,
          },
          {
            id: "3p-weekly",
            kind: "weekly",
            label: "Claude and GPT weekly",
            usedPercent: 100,
            resetsAt: "2026-12-29T08:37:00Z",
            windowDurationMins: 7 * 24 * 60,
          },
        ],
        "agy-a2",
      ),
      displayName: "A2",
      accentColor: "#19c3d8",
      quotaPlan: { preset: "free" },
    },
  ];
  await page.viewport(1280, 800);
  await using _screen = await render(
    <CompactUsageControl
      {...report}
      accounts={accounts}
      drivers={new Set(["codex", "claudeAgent", "antigravity"])}
      now={now}
      onOpenFullView={() => {}}
    />,
  );
  await userEvent.hover(trigger());
  const popup = page.getByRole("dialog");
  await expect.element(popup).toBeVisible();
  expect(popup.element().getBoundingClientRect().width).toBeLessThanOrEqual(770);

  const codex = popup.getByRole("region", { name: "Codex" });
  const agy = popup.getByRole("region", { name: "Antigravity" });
  const saia = popup.getByRole("region", { name: "SAIA" });
  expect(agy.element().getBoundingClientRect().width).toBeGreaterThan(
    codex.element().getBoundingClientRect().width * 1.25,
  );

  await expect.element(codex.getByText("↻ 1d 2h", { exact: true })).toBeVisible();
  await expect.element(codex.getByText(/^[A-Za-z]{3}\.?\s+\d{2}:\d{2}/)).toBeVisible();
  await expect.element(saia.getByText("↻ 2h 42m", { exact: true })).toBeVisible();
  await expect.element(saia.getByText(/^[A-Za-z]{3}\.?\s+\d{2}:\d{2}/)).toBeVisible();
  await expect.element(agy.getByText("Gemini", { exact: true })).toBeVisible();
  await expect.element(agy.getByText("Claude/GPT", { exact: true })).toBeVisible();
  expect(agy.getByText("Session", { exact: true }).elements()).toHaveLength(2);
  expect(agy.getByText("Weekly", { exact: true }).elements()).toHaveLength(2);
  const a1Width = agy
    .getByRole("img", { name: "A1: 52% left" })
    .element()
    .getBoundingClientRect().width;
  const a2Width = agy
    .getByRole("img", { name: "A2: 47% left" })
    .element()
    .getBoundingClientRect().width;
  expect(a1Width).toBeGreaterThan(a2Width * 3);
  const dayLabel = saia.getByText("Day (669/800)", { exact: true }).element() as HTMLElement;
  expect(dayLabel.scrollWidth).toBeLessThanOrEqual(dayLabel.clientWidth);
});

it.each([5, 6])(
  "caps desktop popup at four columns and wraps cleanly with %i quota sources",
  async (sourceCount) => {
    const now = Date.parse("2026-12-25T20:18:00Z");
    const httpAccounts = ["SAIA", "Pool B", "Pool C"].slice(0, sourceCount - 3).map((label) => ({
      id: label.toLowerCase().replaceAll(" ", "-"),
      label,
      windows: [
        {
          id: "day",
          kind: "other" as const,
          label: "Day (669/800)",
          usedPercent: 16,
          resetsAt: "2026-12-25T23:00:00Z",
        },
      ],
    }));
    const report = compactUsageReport(
      new Map([
        [
          EnvironmentId.make("hub"),
          {
            entry: { target: { label: "hub" } },
            serverConfig: {
              providers: [],
              usageLimitSources: [
                {
                  id: UsageLimitSourceId.make("gateways"),
                  kind: "http",
                  label: "Gateways",
                  checkedAt: "2026-12-25T20:15:00Z",
                  accounts: [],
                  quotaAccounts: httpAccounts,
                },
              ],
            },
          },
        ],
      ]),
    );
    const accounts: LimitAccount[] = [
      account("codex", [
        {
          id: "weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent: 50,
          resetsAt: "2026-12-26T22:18:00Z",
          windowDurationMins: 7 * 24 * 60,
        },
      ]),
      account("claudeAgent", [
        {
          id: "weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent: 31,
          resetsAt: "2026-12-31T17:18:00Z",
          windowDurationMins: 7 * 24 * 60,
        },
      ]),
      {
        ...account(
          "antigravity",
          [
            {
              id: "gemini-weekly",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 48,
              resetsAt: "2026-12-27T08:15:00Z",
              windowDurationMins: 7 * 24 * 60,
            },
          ],
          "agy-a1",
        ),
        displayName: "A1",
        accentColor: "#345bb2",
        quotaPlan: { preset: "ai-pro" },
      },
      {
        ...account(
          "antigravity",
          [
            {
              id: "gemini-weekly",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 53,
              resetsAt: "2026-12-26T22:18:00Z",
              windowDurationMins: 7 * 24 * 60,
            },
          ],
          "agy-a2",
        ),
        displayName: "A2",
        accentColor: "#19c3d8",
        quotaPlan: { preset: "free" },
      },
    ];
    await page.viewport(1280, 800);
    await using _screen = await render(
      <CompactUsageControl
        {...report}
        accounts={accounts}
        drivers={new Set(["codex", "claudeAgent", "antigravity"])}
        now={now}
        onOpenFullView={() => {}}
      />,
    );
    await userEvent.hover(trigger());
    const popup = page.getByRole("dialog");
    await expect.element(popup).toBeVisible();
    const popupEl = popup.element();
    expect(popupEl.getBoundingClientRect().width).toBeLessThanOrEqual(770);
    expect(popupEl.scrollWidth).toBeLessThanOrEqual(popupEl.clientWidth);

    const row1 = ["Codex", "Claude", "Antigravity", "SAIA"].map((name) =>
      popup.getByRole("region", { name }).element().getBoundingClientRect(),
    );
    for (const rect of row1.slice(1)) {
      expect(Math.abs(rect.top - row1[0]!.top)).toBeLessThanOrEqual(1);
    }
    expect(row1[0]!.left).toBeLessThan(row1[1]!.left);
    expect(row1[1]!.left).toBeLessThan(row1[2]!.left);
    expect(row1[2]!.left).toBeLessThan(row1[3]!.left);

    const poolBEl = popup.getByRole("region", { name: "Pool B" }).element();
    const poolBRect = poolBEl.getBoundingClientRect();
    expect(poolBRect.top).toBeGreaterThanOrEqual(row1[0]!.bottom - 1);
    expect(getComputedStyle(poolBEl).borderLeftWidth).toBe("0px");

    if (sourceCount === 6) {
      const poolCRect = popup
        .getByRole("region", { name: "Pool C" })
        .element()
        .getBoundingClientRect();
      expect(Math.abs(poolCRect.top - poolBRect.top)).toBeLessThanOrEqual(1);
      expect(poolCRect.left).toBeGreaterThan(poolBRect.left);
    }

    for (const { label } of httpAccounts) {
      const section = popup.getByRole("region", { name: label });
      const dayLabel = section.getByText("Day (669/800)", { exact: true }).element() as HTMLElement;
      expect(dayLabel.scrollWidth).toBeLessThanOrEqual(dayLabel.clientWidth);
    }
  },
);
