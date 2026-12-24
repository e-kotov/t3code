import "~/index.css";
import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
} from "@t3tools/contracts/providerInstance";
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { ForkProviderQuotaPlanRow } from "./ForkProviderQuotaPlanRow";

function Harness({
  initial,
  onUpdate,
}: {
  readonly initial: ProviderInstanceConfig;
  readonly onUpdate: (next: ProviderInstanceConfig) => void;
}) {
  const [instance, setInstance] = useState(initial);
  return (
    <ForkProviderQuotaPlanRow
      instanceId={ProviderInstanceId.make("antigravity")}
      instance={instance}
      liveProvider={undefined}
      readOnly={false}
      onUpdate={(next) => {
        setInstance(next);
        onUpdate(next);
      }}
    />
  );
}

it("lets the user select an Antigravity preset, custom weight, or return to Auto", async () => {
  const onUpdate = vi.fn();
  const initial: ProviderInstanceConfig = {
    driver: ProviderDriverKind.make("antigravity"),
    displayName: "A1",
  };
  await using _screen = await render(<Harness initial={initial} onUpdate={onUpdate} />);

  const trigger = page.getByRole("combobox", { name: "Subscription plan" });
  await expect.element(trigger).toHaveTextContent("Auto (not detected · 1x)");

  await userEvent.click(trigger);
  await userEvent.click(page.getByRole("option", { name: "AI Pro (5x)" }));
  expect(onUpdate).toHaveBeenLastCalledWith({
    ...initial,
    quotaPlan: { preset: "ai-pro" },
  });

  await userEvent.click(trigger);
  await userEvent.click(page.getByRole("option", { name: "Custom" }));
  expect(onUpdate).toHaveBeenLastCalledWith({
    ...initial,
    quotaPlan: { preset: "custom", weight: 5 },
  });

  const weightInput = page.getByRole("textbox", { name: "Relative weight" });
  await expect.element(weightInput).toHaveValue("5");
  await userEvent.clear(weightInput);
  await userEvent.type(weightInput, "12.5");
  await userEvent.tab();
  expect(onUpdate).toHaveBeenLastCalledWith({
    ...initial,
    quotaPlan: { preset: "custom", weight: 12.5 },
  });

  await userEvent.click(trigger);
  await userEvent.click(page.getByRole("option", { name: "Auto (not detected · 1x)" }));
  expect(onUpdate).toHaveBeenLastCalledWith(initial);
});

it.each(["cursor", "constructor"])(
  "does not render or crash for unsupported driver %s",
  async (driver) => {
    await using _screen = await render(
      <ForkProviderQuotaPlanRow
        instanceId={ProviderInstanceId.make(driver)}
        instance={{ driver: ProviderDriverKind.make(driver) }}
        liveProvider={undefined}
        readOnly={false}
        onUpdate={() => {}}
      />,
    );
    expect(page.getByRole("combobox", { name: "Subscription plan" }).elements()).toHaveLength(0);
  },
);
