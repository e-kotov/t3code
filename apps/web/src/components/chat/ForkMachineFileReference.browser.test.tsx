import { expect, it, vi } from "vite-plus/test";
import { EnvironmentId } from "@t3tools/contracts";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import { render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachineFileReferenceView } from "./ForkMachineFileReference";

const reference = { environmentId: "linux", path: "/work/report #100%.pdf", line: 42 };
const mac = { environmentId: "mac", cwd: "/work" };
const linux = { environmentId: "linux", cwd: "/work" };

it("displays the exact destination but never opens or copies on render; a deliberate click copies the path", async () => {
  const onCopy = vi.fn();
  const onOpenPicker = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      active={mac}
      copied={false}
      onCopy={onCopy}
      onOpenPicker={onOpenPicker}
    />,
  );
  await expect.element(screen.getByText("Linux · report #100%.pdf:42")).toBeVisible();
  await screen.getByText("Linux · report #100%.pdf:42").hover();
  expect(onOpenPicker).not.toHaveBeenCalled();
  expect(onCopy).not.toHaveBeenCalled();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Copy path" }).click();
  expect(onCopy).toHaveBeenCalledWith(reference.path);
  expect(onOpenPicker).not.toHaveBeenCalled();
});

it("opens the ordinary picker only after selection of the destination's project and a click, without conveying the path", async () => {
  const onCopy = vi.fn();
  const onOpenPicker = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      active={linux}
      copied={false}
      onCopy={onCopy}
      onOpenPicker={onOpenPicker}
    />,
  );
  const picker = screen.getByRole("button", { name: "File picker" });
  await expect.element(picker).toBeVisible();
  expect(onOpenPicker).not.toHaveBeenCalled();
  await picker.click();
  expect(onOpenPicker).toHaveBeenCalledTimes(1);
  expect(onOpenPicker).toHaveBeenCalledWith();
  expect(onCopy).not.toHaveBeenCalled();
});

it.each([null, "Linux"])(
  "does not offer the picker when the named machine is unknown or disconnected",
  async (label) => {
    const onOpenPicker = vi.fn();
    await using screen = await render(
      <ForkMachineFileReferenceView
        reference={reference}
        label={label}
        connected={false}
        active={linux}
        copied={false}
        onCopy={vi.fn()}
        onOpenPicker={onOpenPicker}
      />,
    );
    await expect.element(screen.getByText("(Not connected)")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "File picker" }))
      .not.toBeInTheDocument();
    expect(onOpenPicker).not.toHaveBeenCalled();
  },
);

it("does not offer a picker for a different selected project on the named machine", async () => {
  const onOpenPicker = vi.fn();
  await using screen = await render(
    <ForkMachineFileReferenceView
      reference={reference}
      label="Linux"
      connected
      active={{ ...linux, cwd: "/other" }}
      copied={false}
      onCopy={vi.fn()}
      onOpenPicker={onOpenPicker}
    />,
  );
  await expect.element(screen.getByText("Choose a project · Linux")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  expect(onOpenPicker).not.toHaveBeenCalled();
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
  const references = screen.container.querySelectorAll<HTMLElement>("[data-machine-file-reference]");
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
  expect(screen.container.querySelector(".chat-markdown-file-link")).toBeNull();
  await expect.element(screen.getByRole("button", { name: "File picker" })).not.toBeInTheDocument();
  await shown.first().hover();
  expect(openFile).not.toHaveBeenCalled();
});
