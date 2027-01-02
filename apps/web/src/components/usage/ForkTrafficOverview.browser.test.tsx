import "~/index.css";
import { expect, it } from "vite-plus/test";
import { useState } from "react";
import { render } from "../../../test/render";
import { ForkTrafficOverview, type ChartGroup, type TableGroup } from "./ForkTrafficOverview";
import { applyDelta, dayStart, makeBucket } from "../../connection/forkTrafficHistoryModel";

it("renders local history with the usage chart, exact totals and machine, harness and project breakdowns", async () => {
  const at = Date.UTC(2027, 0, 7, 12);
  const day = dayStart(at);
  const bucket = makeBucket(day);
  applyDelta(bucket, {
    at,
    day,
    environment: "a",
    bytes: 2048,
    kind: "record",
    category: "backgroundOnly",
    metadata: { harness: "codex", project: "p" },
  });
  applyDelta(bucket, { at, day, environment: "a", bytes: 512, kind: "record", direction: "sent" });
  function Overview() {
    const [chartGroup, setChartGroup] = useState<ChartGroup>("activity");
    const [tableGroup, setTableGroup] = useState<TableGroup>("machine");
    return (
      <ForkTrafficOverview
        buckets={[bucket]}
        days={7}
        updatedAt={at}
        incomplete={false}
        filters={{}}
        machineLabels={new Map([["a", "Lab server"]])}
        projectLabels={new Map([["a/p", { project: "مشروع", machine: "Lab server" }]])}
        timestampFormat="24-hour"
        chartGroup={chartGroup}
        tableGroup={tableGroup}
        onChartGroupChange={setChartGroup}
        onTableGroupChange={setTableGroup}
      />
    );
  }
  await using screen = await render(<Overview />);
  await expect
    .element(screen.getByRole("heading", { name: "Daily received traffic" }))
    .toBeVisible();
  await expect
    .element(screen.getByRole("img", { name: "Received traffic over time" }))
    .toBeVisible();
  await expect.element(screen.getByRole("rowheader", { name: "Lab server" })).toBeVisible();
  await expect
    .element(screen.getByRole("row", { name: /Lab server/ }).getByText("512 B", { exact: true }))
    .toBeVisible();
  await expect.element(screen.getByText("2.5 KiB", { exact: true })).toBeVisible();
  await screen
    .getByRole("group", { name: "Traffic breakdown grouping" })
    .getByRole("button", { name: "Harness", exact: true })
    .click();
  await expect.element(screen.getByRole("rowheader", { name: "Codex" })).toBeVisible();
  await expect
    .element(screen.getByRole("rowheader", { name: "Unattributed / shared" }))
    .toBeVisible();
  await screen
    .getByRole("group", { name: "Traffic breakdown grouping" })
    .getByRole("button", { name: "Project", exact: true })
    .click();
  await expect.element(screen.getByRole("rowheader", { name: "مشروع · Lab server" })).toBeVisible();
  await expect.element(screen.getByText("مشروع", { exact: true })).toHaveAttribute("dir", "rtl");
});
