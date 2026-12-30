import "~/index.css";
import { expect, it, vi } from "vite-plus/test";
import { render } from "../../../test/render";
import {
  ForkTrafficCapability,
  ForkTrafficSummary,
  ForkUsageTrafficSwitch,
} from "./ForkTrafficPage";

it("mounts the traffic pane only on desktop and unmounts the metrics reader while it is open", async () => {
  const metrics = vi.fn((openTraffic: (() => void) | undefined) => (
    <div>
      <p>Usage reader</p>
      {openTraffic ? (
        <button type="button" onClick={openTraffic}>
          Traffic
        </button>
      ) : null}
    </div>
  ));
  const traffic = vi.fn((closeTraffic: () => void) => (
    <button type="button" onClick={closeTraffic}>
      Return to usage
    </button>
  ));
  const view = (desktop: boolean) => (
    <ForkTrafficCapability value={desktop}>
      <ForkUsageTrafficSwitch renderMetrics={metrics} renderTraffic={traffic} />
    </ForkTrafficCapability>
  );
  await using screen = await render(view(false));
  await expect.element(screen.getByText("Usage reader")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Traffic" })).not.toBeInTheDocument();
  expect(traffic).not.toHaveBeenCalled();
  await screen.rerender(view(true));
  await screen.getByRole("button", { name: "Traffic" }).click();
  await expect.element(screen.getByText("Usage reader")).not.toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "Return to usage" })).toBeVisible();
  metrics.mockClear();
  await screen.rerender(view(true));
  expect(metrics).not.toHaveBeenCalled();
  await screen.getByRole("button", { name: "Return to usage" }).click();
  await expect.element(screen.getByText("Usage reader")).toBeVisible();
});

it("shows per-environment received and sent data and inclusive totals with scope", async () => {
  await using screen = await render(
    <ForkTrafficSummary
      snapshot={{
        since: 0,
        environments: [
          { environmentId: "a", received: 2048n, sent: 1024n },
          { environmentId: "b", received: 512n, sent: 256n },
        ],
        other: { received: 4n, sent: 8n },
        total: { received: 2564n, sent: 1288n },
      }}
      environmentLabels={new Map([["a", "Lab server"]])}
    />,
  );
  await expect.element(screen.getByRole("heading", { name: "Traffic" })).toBeVisible();
  await expect.element(screen.getByText(/HTTP, TLS, network and OS overhead/)).toBeVisible();
  const lab = screen.getByRole("row", { name: /Lab server/ });
  await expect.element(lab.getByText("2 KiB", { exact: true })).toBeVisible();
  await expect.element(lab.getByText("2,048 B", { exact: true })).toBeVisible();
  await expect.element(lab.getByText("1 KiB", { exact: true })).toBeVisible();
  await expect.element(lab.getByText("3 KiB", { exact: true })).toBeVisible();
  await expect.element(screen.getByRole("rowheader", { name: "b", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("row", { name: /Other environments/ })).toBeVisible();
  await expect.element(screen.getByText("3.76 KiB", { exact: true })).toBeVisible();
});
