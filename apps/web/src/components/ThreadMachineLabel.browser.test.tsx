import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { resolveEnvironmentMachineKind } from "@t3tools/contracts/server";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import { ThreadContextChip } from "./ThreadContextChip";

type MachineEnvironment = {
  label: string;
  serverConfig: Parameters<typeof resolveEnvironmentMachineKind>[0];
} | null;

const state = vi.hoisted(() => ({
  environment: undefined as Atom.Writable<MachineEnvironment> | undefined,
}));

vi.mock("../state/presentation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../state/presentation")>()),
  useEnvironmentPresentation: () => {
    if (!state.environment) throw new Error("Environment not configured");
    const environment = useAtomValue(state.environment);
    return {
      isReady: true,
      presentation: environment
        ? {
            entry: { target: { label: environment.label } },
            serverConfig: environment.serverConfig,
          }
        : null,
    };
  },
}));
vi.mock("../state/entities", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../state/entities")>()),
  useThreadShell: () => null,
  useProject: () => null,
}));

function setup() {
  const environment = Atom.make<MachineEnvironment>({
    label: "Raven",
    serverConfig: null,
  });
  state.environment = environment;
  return { environment, registry: AtomRegistry.make() };
}

it("keeps a thread's destination and copied reference while its machine is renamed or removed", async () => {
  const { environment, registry } = setup();
  const environmentId = EnvironmentId.make("3f2a1b4c-9d11-4f44-8e00-4c2e3355b7d9");
  const threadId = ThreadId.make("routing-thread");
  const copyMarkdown = `[Routing](t3-thread://v2/${environmentId}/${threadId})`;
  try {
    await using screen = await render(
      <RegistryContext value={registry}>
        <ThreadContextChip
          record={{ environmentId, threadId, title: "Routing" }}
          copyMarkdown={copyMarkdown}
        />
      </RegistryContext>,
    );
    const link = screen.getByRole("link", { name: "Thread, Routing, on Raven", exact: true });
    await expect.element(link).toBeVisible();
    expect(link.element().textContent).toContain("Raven · Routing");
    await expect.element(link).toHaveAttribute("href", `/${environmentId}/${threadId}`);
    await expect.element(link).toHaveAttribute("data-markdown-copy", copyMarkdown);
    await expect
      .element(link.element().querySelector<SVGSVGElement>(".lucide-server"))
      .toBeVisible();

    registry.set(environment, {
      label: "Raven HPC",
      serverConfig: {
        environment: { platform: { os: "linux", arch: "x64", machine: "server" } },
        settings: { environmentIcon: "laptop" },
      },
    });
    const renamed = screen.getByRole("link", {
      name: "Thread, Routing, on Raven HPC",
      exact: true,
    });
    await expect.element(renamed).toBeVisible();
    expect(renamed.element().textContent).toContain("Raven HPC · Routing");
    await expect
      .element(renamed.element().querySelector<SVGSVGElement>(".lucide-laptop"))
      .toBeVisible();

    const longName = "Raven research workstation with a machine name wider than the inline label";
    registry.set(environment, { label: longName, serverConfig: null });
    const longLink = screen.getByRole("link", { name: `Thread, Routing, on ${longName}` });
    await expect.element(longLink).toBeVisible();
    expect(longLink.element().textContent).toContain(`${longName} · Routing`);
    await userEvent.hover(longLink);
    const tooltip = () => document.querySelector<HTMLDivElement>('[data-slot="tooltip-popup"]');
    await vi.waitFor(() => expect(tooltip()?.textContent).toContain(longName));
    await expect.element(tooltip()).toBeVisible();
    await userEvent.unhover(longLink);
    await vi.waitFor(() => expect(tooltip()).toBeNull());

    registry.set(environment, null);
    const unknown = screen.getByRole("link", { name: "Thread, Routing", exact: true });
    await expect.element(unknown).toHaveAttribute("href", `/${environmentId}/${threadId}`);
    expect(unknown.element().textContent).toContain("Unknown machine · Routing");
    await vi.waitFor(() => expect(unknown.element().textContent).not.toContain(environmentId));
    await expect.element(unknown).toHaveAttribute("data-markdown-copy", copyMarkdown);
    await expect
      .element(unknown.element().querySelector<SVGSVGElement>(".lucide-circle-dashed"))
      .toBeVisible();
    await userEvent.hover(unknown);
    await vi.waitFor(() => {
      expect(tooltip()?.textContent).toContain("Unknown machine");
      expect(tooltip()?.textContent).toContain(environmentId);
    });
    await expect.element(tooltip()).toBeVisible();
  } finally {
    registry.dispose();
  }
});
