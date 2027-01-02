import { expect, it } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";
import {
  ForkAccountQuotaPercent,
  ForkBlockedQuotaCaption,
  ForkPoolQuotaPercent,
} from "./ForkPooledQuotaReadout";

it("keeps a blocked account's reported percentage, muted style, and positive remainder", async () => {
  await using screen = await render(
    <div>
      <ForkAccountQuotaPercent
        remaining={100}
        window={{ usedPercent: 0 }}
        blockedBy="Weekly"
        showUsed={false}
      />
      <ForkAccountQuotaPercent remaining={0} window={{ usedPercent: 99.6 }} showUsed={false} />
      <ForkAccountQuotaPercent
        remaining={0}
        window={{ usedPercent: 99.6 }}
        blockedBy="Weekly"
        showUsed
      />
    </div>,
  );
  for (const [label, muted] of [
    ["100%", true],
    ["<1%", false],
    [">99%", true],
  ] as const) {
    const value = screen.getByText(label, { exact: true });
    await expect.element(value).toBeVisible();
    expect(value.element().classList.contains("text-muted-foreground")).toBe(muted);
  }
});

it("preserves the separate bar and legend captions and decorative locks", async () => {
  await using screen = await render(
    <div>
      <div data-testid="bar">
        <ForkBlockedQuotaCaption variant="bar" blockedBy="Weekly" shortReadingExpired />
      </div>
      <div data-testid="legend">
        <ForkBlockedQuotaCaption variant="legend" blockedBy="Daily" />
      </div>
    </div>,
  );
  const bar = screen.getByTestId("bar").element();
  const legend = screen.getByTestId("legend").element();
  expect(bar.textContent).toBe("Unavailable · Weekly · Outdated");
  expect(legend.textContent).toBe("Unavailable · Daily");
  expect(bar.querySelector("span.truncate")).not.toBeNull();
  expect(legend.querySelector("span.truncate")).toBeNull();
  expect(bar.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  expect(legend.querySelector("svg[aria-hidden='true']")).not.toBeNull();
});

it("uses effective remaining quota but reported consumption and only locks a fully blocked remainder", async () => {
  const blocked = { blockedBy: "Weekly" };
  const full = {
    members: [blocked, {}],
    currentMembers: [blocked],
    remainingPercent: 0,
    reportedUsedPercent: 20,
  };
  const partial = { ...full, currentMembers: [blocked, {}], remainingPercent: 40 };
  await using screen = await render(
    <div>
      <div data-testid="remaining">
        <ForkPoolQuotaPercent pool={full} showUsed={false} />
      </div>
      <div data-testid="used">
        <ForkPoolQuotaPercent pool={full} showUsed />
      </div>
      <div data-testid="partial">
        <ForkPoolQuotaPercent pool={partial} showUsed={false} />
      </div>
    </div>,
  );
  for (const [id, label, locked] of [
    ["remaining", "0%", true],
    ["used", "20%", false],
    ["partial", "40%", false],
  ] as const) {
    const node = screen.getByTestId(id).element();
    expect(node.textContent).toBe(label);
    expect(Boolean(node.querySelector("svg[aria-hidden='true']"))).toBe(locked);
    expect(node.firstElementChild?.classList.contains("text-muted-foreground")).toBe(locked);
  }
});
