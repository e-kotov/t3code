import "~/index.css";
import {
  ProviderDriverKind,
  type ProviderInstanceConfig,
} from "@t3tools/contracts/providerInstance";
import { providerPermissionChoices } from "@t3tools/shared/forkProviderPermissions";
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { ProviderPermissionsSelect } from "./ForkProviderPermissionsRow";

const PI: ProviderInstanceConfig = { driver: ProviderDriverKind.make("pi"), displayName: "Pi" };

function Harness({ onUpdate }: { readonly onUpdate: (next: ProviderInstanceConfig) => void }) {
  const [instance, setInstance] = useState(PI);
  const choices = providerPermissionChoices({
    instance,
    supportedRuntimeModes: ["approval-required", "auto-accept-edits", "full-access"],
    capabilities: { providerPermissions: true },
    managedPolicy: undefined,
  });
  return choices === null ? null : (
    <ProviderPermissionsSelect
      instance={instance}
      readOnly={false}
      choices={choices}
      managedPolicy={undefined}
      onUpdate={(next) => {
        setInstance(next);
        onUpdate(next);
      }}
    />
  );
}

it("sets a provider's own mode, offers only supported ones, and returns to the default", async () => {
  const onUpdate = vi.fn();
  await using _screen = await render(<Harness onUpdate={onUpdate} />);
  const trigger = page.getByRole("combobox", { name: "Default permissions" });
  await expect.element(trigger).toHaveTextContent("Use default");

  await userEvent.click(trigger);
  await expect.element(page.getByRole("option", { name: /^Full access/ })).toBeVisible();
  if (import.meta.env.VITE_PROVIDER_PERMISSIONS_CAPTURE === "1") {
    await page.screenshot({ path: "../../../../../.t3/provider-permissions-evidence/open.png" });
  }
  // Option names include the description, so an offered Auto would add a fifth entry.
  expect(
    page
      .getByRole("option")
      .elements()
      .map((option) => option.querySelector(".font-medium")?.textContent ?? option.textContent),
  ).toEqual(["Use default", "Supervised", "Auto-accept edits", "Full access"]);
  await userEvent.click(page.getByRole("option", { name: /^Full access/ }));
  expect(onUpdate).toHaveBeenLastCalledWith({ ...PI, defaultRuntimeMode: "full-access" });
  await expect.element(trigger).toHaveTextContent("Full access");

  await userEvent.click(trigger);
  await userEvent.click(page.getByRole("option", { name: "Use default" }));
  expect(onUpdate).toHaveBeenLastCalledWith(PI);
  await expect.element(trigger).toHaveTextContent("Use default");
});
