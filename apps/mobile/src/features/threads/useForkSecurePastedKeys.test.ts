import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { forkSecurePasteEditorGuards, useSecurePastedKeys } from "./useForkSecurePastedKeys";

const key = "SYNTHETIC_KEY_FIXTURE_0123456789";
const state = vi.hoisted(() => ({
  text: "start end",
  page: "A",
  ownsActiveDraft: true,
  name: "TEST",
  generation: 0,
  buttons: [] as Array<{ onPress: () => void }>,
  dismiss: () => {},
  navigate: () => {},
  insert: vi.fn(),
  rememberSelection: vi.fn(),
  fill: vi.fn(),
  store: vi.fn(),
}));
vi.mock("react", () => ({
  useLayoutEffect: (fn: () => void) => fn(),
  useRef: <T>(current: T) => ({ current }),
  useState: <T>(value: T) => [value, vi.fn()],
}));
vi.mock("gt-react-native", () => ({
  useGT: () => (strings: TemplateStringsArray) => strings.join(""),
}));
vi.mock("@t3tools/client-runtime/secret-request", () => ({
  pastedSecretsInEdit: (_previous: string, next: string) => {
    const start = next.indexOf(key);
    return start < 0
      ? null
      : {
          start,
          end: start + key.length,
          text: "",
          secrets: [{ name: state.name, value: key }],
        };
  },
  pastedSecretNameProblem: (name: string) =>
    name.startsWith("KNOWN_SECRET_ALIAS") ? "invalid" : null,
  pastedSecretReferenceFiles: () => [],
  uniquePastedSecretName: (name: string) => name,
  pastedSecretReference: (name: string, file: string) => `${name}:${file}`,
}));
vi.mock("../../components/ui/Dialog", () => ({
  alert: (
    _title: string,
    _message: string,
    buttons: typeof state.buttons,
    options: { onDismiss: () => void },
  ) => {
    state.buttons = buttons;
    state.dismiss = options.onDismiss;
  },
}));
vi.mock("../../lib/rootNavigation", () => ({
  rootNavigationRef: {
    addListener: (_event: string, listener: () => void) => {
      state.navigate = listener;
      return () => {
        state.navigate = () => {};
      };
    },
  },
}));
vi.mock("../../state/server", () => ({ serverEnvironment: {} }));
vi.mock("../../state/use-atom-command", () => ({ useAtomCommand: () => state.store }));
vi.mock("../../state/use-composer-drafts", () => ({
  getComposerDraftSnapshot: () => ({ text: state.text }),
  insertComposerDraftText: state.insert,
  rememberComposerDraftSelection: state.rememberSelection,
}));
vi.mock("./SecretRequestCard", () => ({ fillPendingSecretRequest: state.fill }));
vi.mock("./threadForkNavigation", () => ({
  watchShownPage: () => {
    const page = state.page;
    return () => state.page === page;
  },
}));

const hook = (canStore = true, canFill = false) =>
  useSecurePastedKeys({
    environmentId: "environment" as EnvironmentId,
    threadId: "thread" as ThreadId,
    draftKey: "draft",
    scope: "scope",
    hidden: false,
    onQuarantine: vi.fn(),
    restoreFocus: vi.fn(),
    ownsActiveDraft: () => state.ownsActiveDraft,
    readResetGeneration: () => state.generation,
    canStore,
    canFill,
  });

describe("React Native secret paste gate", () => {
  beforeEach(() => {
    state.text = "start end";
    state.page = "A";
    state.ownsActiveDraft = true;
    state.name = "TEST";
    state.generation = 0;
    state.buttons = [];
    vi.resetAllMocks();
    vi.stubGlobal("requestAnimationFrame", (_callback: FrameRequestCallback) => 0);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("restores selection after explicitly accepting an inline paste through the editor gate", () => {
    const ordinary = vi.fn();
    const select = vi.fn();
    const guards = forkSecurePasteEditorGuards(
      hook(),
      "draft",
      () => true,
      ordinary,
      select,
      vi.fn(),
    );
    const next = `start ${key}end`;
    const caret = { start: 6 + key.length, end: 6 + key.length };
    expect(guards.acceptEditorTextEdit?.(next)).toBe(false);
    expect(ordinary).not.toHaveBeenCalled();
    state.buttons[1]!.onPress();
    expect(ordinary).toHaveBeenCalledWith(next);
    expect(state.rememberSelection).toHaveBeenCalledWith("draft", next, caret);
    expect(select).toHaveBeenCalledWith(caret);
  });

  it("quarantines native inline text before forwarding and drops it on dismissal", () => {
    const paste = hook();
    const ordinary = vi.fn();
    expect(paste.interceptEdit(state.text, `start ${key}end`, ordinary)).toBe(true);
    expect(paste.acceptsEditorEvent()).toBe(false);
    expect(paste.isPending()).toBe(true);
    state.dismiss();
    expect(paste.isPending()).toBe(false);
    expect(paste.acceptsEditorEvent()).toBe(false);
    expect(ordinary).not.toHaveBeenCalled();
    expect(state.insert).not.toHaveBeenCalled();
  });

  it("requires explicit consent before forwarding a native long or context paste without storage", () => {
    const paste = hook(false);
    const ordinary = vi.fn();
    expect(paste.interceptExplicitPaste(state.text, 6, 6, `long ${key} text`, ordinary)).toBe(true);
    expect(ordinary).not.toHaveBeenCalled();
    expect(state.buttons).toHaveLength(2);
    state.buttons[1]!.onPress();
    expect(ordinary).toHaveBeenCalledOnce();
  });

  it("retains nonsecret content and inserts only a reference after private save", async () => {
    const paste = hook();
    const ordinary = vi.fn();
    state.store.mockResolvedValue({ _tag: "Success", value: { file: "private/ref" } });
    paste.interceptExplicitPaste(state.text, 6, 6, `long ${key} text`, ordinary);
    state.buttons[2]!.onPress();
    await vi.waitFor(() => expect(paste.isPending()).toBe(false));
    expect(state.insert).toHaveBeenCalledWith("draft", "long  text TEST:private/ref ", {
      text: state.text,
      start: 6,
      end: 6,
    });
    expect(ordinary).not.toHaveBeenCalled();
  });

  it.each(["KNOWN_SECRET_ALIAS_FIXTURE", "TAG_" + key.toLowerCase()])(
    "does not expose a credential-shaped alias in a private reference",
    async (alias) => {
      const paste = hook();
      state.name = alias;
      state.store.mockResolvedValue({ _tag: "Success", value: { file: "private/ref" } });
      paste.interceptEdit(state.text, `start ${key}end`, vi.fn());
      state.buttons[2]!.onPress();
      await vi.waitFor(() => expect(paste.isPending()).toBe(false));
      expect(state.insert).toHaveBeenCalledWith("draft", "API_KEY:private/ref ", {
        text: state.text,
        start: 6,
        end: 6,
      });
      expect(JSON.stringify(state.insert.mock.calls)).not.toContain(alias);
    },
  );

  it("invalidates old dialog actions even after navigating away and back", () => {
    const paste = hook();
    const ordinary = vi.fn();
    paste.interceptEdit(state.text, `start ${key}end`, ordinary);
    state.page = "B";
    state.navigate();
    state.page = "A";
    state.buttons[1]!.onPress();
    expect(ordinary).not.toHaveBeenCalled();
  });

  it("rejects a dialog action after synchronous draft ownership changes", () => {
    const paste = hook();
    const ordinary = vi.fn();
    paste.interceptEdit(state.text, `start ${key}end`, ordinary);
    state.ownsActiveDraft = false;
    state.buttons[1]!.onPress();
    expect(ordinary).not.toHaveBeenCalled();
  });

  it("ignores an async private save after the draft is reset", async () => {
    const paste = hook();
    let complete!: () => void;
    state.store.mockReturnValue(
      new Promise((resolve) => {
        complete = () => resolve({ _tag: "Success", value: { file: "private/ref" } });
      }),
    );
    paste.interceptEdit(state.text, `start ${key}end`, vi.fn());
    state.buttons[2]!.onPress();
    state.generation += 1;
    complete();
    await vi.waitFor(() => expect(paste.isPending()).toBe(false));
    expect(state.insert).not.toHaveBeenCalled();
  });
});
