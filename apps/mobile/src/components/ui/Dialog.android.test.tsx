import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vite-plus/test";

// Every click handler a button was rendered with, so a test can deliver a
// native event that was dispatched against an older render.
const renderedClicks = vi.hoisted(() => [] as Array<() => void>);
const native = vi.hoisted(() => ({ back: () => {} }));

vi.mock("@expo/ui/jetpack-compose", () => {
  const Slot = (props: { readonly children?: ReactNode }) => <div>{props.children}</div>;
  const Button = (props: { readonly children?: ReactNode; readonly onClick?: () => void }) => {
    if (props.onClick) renderedClicks.push(props.onClick);
    return <button onClick={props.onClick}>{props.children}</button>;
  };
  return {
    AlertDialog: Object.assign(
      (props: {
        readonly children?: ReactNode;
        readonly onDismissRequest: () => void;
        readonly properties: { readonly dismissOnBackPress: boolean };
      }) => {
        native.back = () => props.properties.dismissOnBackPress && props.onDismissRequest();
        return <Slot>{props.children}</Slot>;
      },
      { Title: Slot, Text: Slot, DismissButton: Slot, ConfirmButton: Slot },
    ),
    Button,
    OutlinedButton: Button,
    Column: Slot,
    FlowRow: Slot,
    Icon: () => null,
    OutlinedTextField: Object.assign(Slot, { Label: Slot, Placeholder: Slot }),
    Text: Slot,
    useNativeState: (value: unknown) => ({ get: () => value }),
  };
});
vi.mock("./NativeThemeHost.android", () => ({
  NativeThemeHost: (props: { readonly children?: ReactNode }) => <div>{props.children}</div>,
}));
vi.mock("../../features/settings/appearance/AppearancePreferencesProvider", () => ({
  useAppearancePreferences: () => ({ themeVariables: {} }),
}));
vi.mock("../../features/settings/appearance/useScaledTextRole", () => ({
  useScaledTextRole: () => ({}),
}));
vi.mock("../../lib/mobileTheme", () => ({ themeColorWithContrast: () => "#ffffff" }));

import { createConnectDeviceDialogQueue } from "../../features/connection/connectDeviceApproval";
import * as Dialog from "./Dialog.android";

const roots: Root[] = [];

function mountHost() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<Dialog.Host />));
  return { root, container };
}

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  renderedClicks.length = 0;
  document.body.innerHTML = "";
});

it("keeps presenting dialogs after an older root's Host unmounts", () => {
  // Android activity replacement mounts the new root before the old one stops.
  const previous = mountHost();
  const current = mountHost();
  roots.splice(roots.indexOf(previous.root), 1);
  act(() => previous.root.unmount());

  act(() => Dialog.alert("Saved", undefined, [{ text: "OK" }]));

  expect(current.container.textContent).toContain("Saved");
});

it("resumes a waiting Connect approval after an unrelated dialog closes", async () => {
  const { container } = mountHost();
  // Module-level dialogs survive Host unmounts, so clear any previous test's alert.
  act(() => renderedClicks.at(-1)?.());
  const queue = createConnectDeviceDialogQueue((dialog, answer) => {
    Dialog.alert(dialog.pairingLinkId, undefined, [{ text: "OK", onPress: () => answer("done") }], {
      onDismiss: () => answer("later"),
    });
  }, Dialog.isDialogSlotIdle);
  const unsubscribe = Dialog.subscribeDialogSlotIdle(queue.resume);
  try {
    act(() => {
      queue.offer([{ kind: "notice", pairingLinkId: "Laptop sign-in" }]);
      queue.offer([{ kind: "approval", pairingLinkId: "Mac mini approval" }]);
      Dialog.alert("Import failed", undefined, [{ text: "Dismiss" }]);
      // An access refresh must not replace the unrelated dialog either.
      queue.offer([]);
    });
    expect(container.textContent).toContain("Import failed");
    expect(container.textContent).not.toContain("Mac mini approval");

    await act(async () => renderedClicks.at(-1)!());
    expect(container.textContent).toContain("Mac mini approval");

    // The preempted notice was not marked as seen.
    await act(async () => renderedClicks.at(-1)!());
    expect(container.textContent).toContain("Laptop sign-in");
    await act(async () => renderedClicks.at(-1)!());
  } finally {
    unsubscribe();
  }
});

it("answers Back like the Cancel button, unless the dialog must stay", () => {
  const { container } = mountHost();
  const cancel = vi.fn();
  const buttons = [{ text: "Cancel", style: "cancel" as const, onPress: cancel }, { text: "Go" }];

  act(() => Dialog.alert("Merge?", undefined, buttons));
  act(() => native.back());
  expect(container.textContent).toBe("");
  expect(cancel).toHaveBeenCalledTimes(1);

  act(() => Dialog.alert("Enter this code", undefined, buttons, { cancelable: false }));
  act(() => native.back());
  expect(container.textContent).toContain("Enter this code");
  expect(cancel).toHaveBeenCalledTimes(1);
});
