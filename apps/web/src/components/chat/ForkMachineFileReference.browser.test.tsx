import { expect, it, vi } from "vite-plus/test";
import { EnvironmentId } from "@t3tools/contracts";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import { render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachineFileReferenceView } from "./ForkMachineFileReference";

const reference = { environmentId: "linux", path: "/work/report #100%.pdf", line: 42 };

it("displays the exact destination but never copies on render; a deliberate click copies the path", async () => {
  const onCopy = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      copied={false}
      onCopy={onCopy}
    />,
  );
  const shown = screen.getByText("Linux · report #100%.pdf:42");
  await expect.element(shown).toBeVisible();
  await shown.hover();
  expect(onCopy).not.toHaveBeenCalled();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Copy path" }).click();
  expect(onCopy).toHaveBeenCalledExactlyOnceWith(reference.path);
});

it("offers the explicit PDF picker only on a connected, known machine", async () => {
  const onBrowse = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      copied={false}
      onCopy={vi.fn()}
      onBrowse={onBrowse}
    />,
  );
  const picker = screen.getByRole("button", { name: "File picker" });
  await picker.hover();
  expect(onBrowse).not.toHaveBeenCalled();
  await picker.click();
  expect(onBrowse).toHaveBeenCalledTimes(1);
  await screen.rerender(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected={false}
      copied={false}
      onCopy={vi.fn()}
      onBrowse={onBrowse}
    />,
  );
  await expect.element(picker).not.toBeInTheDocument();
});

it.each([null, "Linux"])("shows the named machine as unknown or disconnected", async (label) => {
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label={label}
      connected={false}
      copied={false}
      onCopy={vi.fn()}
    />,
  );
  await expect.element(screen.getByText("(Not connected)")).toBeVisible();
  if (label === null) await expect.element(screen.getByText("(Unknown machine)")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Copy path" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
});

it("renders Markdown links and inline-code references as inert machine-labelled references", async () => {
  const href = formatMachineFileReference(reference)!;
  const text = `[Report](${href}) and \`${href}\``;
  using openFile = vi.spyOn(useRightPanelStore.getState(), "openFile");
  await using screen = await render(
    <ChatMarkdown text={text} cwd="/work" environmentId={EnvironmentId.make("mac")} />,
  );
  const shown = screen.getByText("linux · report #100%.pdf:42");
  await expect.element(shown.first()).toBeVisible();
  const references = screen.container.querySelectorAll<HTMLElement>(
    "[data-machine-file-reference]",
  );
  expect(references).toHaveLength(2);
  expect([...references].map((element) => element.dataset.markdownCopy)).toEqual([
    `<${href}>`,
    `<${href}>`,
  ]);
  for (const element of references) {
    expect(element.textContent).toContain("linux · report #100%.pdf:42");
    expect(element.textContent).toContain("Unknown machine");
    expect(element.textContent).toContain("Not connected");
    expect(element.querySelector("a, img, [draggable=true]")).toBeNull();
  }
  expect(screen.container.textContent).toContain("Report");
  expect(screen.container.querySelector(".chat-markdown-file-link")).toBeNull();
  expect(screen.container.querySelector('a[href^="t3-file:"]')).toBeNull();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  await shown.first().hover();
  expect(openFile).not.toHaveBeenCalled();
});
