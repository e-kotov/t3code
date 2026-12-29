import { describe, expect, it, vi } from "vite-plus/test";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  enterManualLinkCode,
  executeManualLink,
  manualLinkInput,
  manualLinkOrigin,
  newManualLinkForm,
  updateManualLinkForm,
  type ManualLinkTarget,
} from "./forkMobileLinkForm.ts";

const source = "source" as EnvironmentId;
const target: ManualLinkTarget = {
  sourceEnvironmentId: source,
  expectedEnvironmentId: "peer" as EnvironmentId,
  expectedLabel: "Target",
  urls: ["https://example.test/", "http://[::1]:8080", "https://example.test"],
  access: "approval-required",
  renewsAt: null,
};
function entered(formTarget = target) {
  const form = newManualLinkForm(formTarget);
  return enterManualLinkCode(form, form.binding, "fake-test-code");
}

describe("explicit mobile links", () => {
  it.each([
    "https://a.test/path",
    "https://a.test?x=1",
    "https://a.test/#x",
    "https://user:pw@a.test",
    "file:///tmp/x",
    "https://a.test\\bad",
    "https://a.test/a/..",
    "https://a.test?",
    "https://@a.test",
    "https://a.test#",
  ])("rejects ambiguous address %s", (address) => {
    expect(manualLinkOrigin(address)).toBeNull();
  });
  it("preserves expected identity even for another address and deduplicates alternatives", () => {
    expect(manualLinkInput(target, " sample ")).toEqual({
      url: "https://example.test",
      alternateUrls: ["http://[::1]:8080"],
      expectedEnvironmentId: "peer",
      expectedLabel: "Target",
      pairingCode: "sample",
      access: "approval-required",
    });
    expect(
      manualLinkInput({ ...target, urls: ["https://new.test"] }, "sample")?.expectedEnvironmentId,
    ).toBe("peer");
    expect(
      manualLinkInput({ ...target, expectedEnvironmentId: null, expectedLabel: null }, "sample"),
    ).toBeNull();
    expect(manualLinkInput({ ...target, expectedEnvironmentId: source }, "sample")).toBeNull();
  });
  it("clears a credential on target/access/relationship changes and rejects delayed A→B→A input", () => {
    const a = entered();
    const b = updateManualLinkForm(a, { ...target, access: "read-only" });
    const a2 = updateManualLinkForm(b, target);
    expect(b.code).toBe("");
    expect(a2.code).toBe("");
    expect(enterManualLinkCode(a2, a.binding, "stale")).toBe(a2);
    expect(updateManualLinkForm(a, { ...target, renewsAt: "new" }).code).toBe("");
    expect(updateManualLinkForm(a, { ...target, urls: ["https://new.test"] }).code).toBe("");
  });
  it("performs no request after scope revocation, and ignores a late completion", async () => {
    const form = entered();
    const link = vi.fn(async () => true);
    expect(await executeManualLink({ form, stillCurrent: () => false, link })).toBe("stale");
    expect(link).not.toHaveBeenCalled();
    let live = true;
    let finish!: (value: boolean) => void;
    const waiting = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    const result = executeManualLink({ form, stillCurrent: () => live, link: waiting });
    expect(waiting).toHaveBeenCalledWith(source, manualLinkInput(target, form.code));
    live = false;
    finish(true);
    expect(await result).toBe("stale");
  });
  it("handles failed request without exposing the failure or pairing code", async () => {
    expect(
      await executeManualLink({
        form: entered(),
        stillCurrent: () => true,
        link: async () => {
          throw new Error("sensitive response");
        },
      }),
    ).toBe("failed");
  });
});

it("serializes explicit submits and discards a finished old form after close and reopen", async () => {
  const { createManualLinkStore } = await import("./forkMobileLinkForm.ts");
  const store = createManualLinkStore();
  store.open(target);
  const a = store.getSnapshot().form!;
  store.code(a.binding, "test");
  let finish!: (value: boolean) => void;
  const link = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  const first = store.submit(a.binding, () => true, link);
  await store.submit(a.binding, () => true, link);
  expect(link).toHaveBeenCalledTimes(1);
  store.close();
  store.open(target);
  const newer = store.getSnapshot().form!;
  store.code(a.binding, "late");
  finish(true);
  await first;
  expect(store.getSnapshot().form).toBe(newer);
  expect(newer.code).toBe("");
});

it("binds permission and source transport identity, not only a saved name", async () => {
  const { sameManualLinkSource, usableManualLinkSource } = await import("./forkMobileLinkForm.ts");
  const state = {
    enabled: true,
    connected: true,
    supported: true,
    allowed: true,
    sessionId: "session",
    generation: 1,
    transport: {},
  };
  expect(usableManualLinkSource(state)).toBe(true);
  expect(sameManualLinkSource(state, { ...state })).toBe(true);
  expect(sameManualLinkSource(state, { ...state, transport: {} })).toBe(false);
  expect(sameManualLinkSource(state, { ...state, sessionId: "other" })).toBe(false);
  expect(sameManualLinkSource(state, { ...state, generation: 2 })).toBe(false);
  const legacy = { ...state, sessionId: null };
  expect(sameManualLinkSource(legacy, { ...legacy })).toBe(true);
  expect(sameManualLinkSource(legacy, { ...legacy, transport: {} })).toBe(false);
  expect(sameManualLinkSource(legacy, { ...legacy, generation: 2 })).toBe(false);
  for (const flag of ["allowed", "supported", "connected", "enabled"] as const)
    expect(sameManualLinkSource(state, { ...state, [flag]: false })).toBe(false);
});

it("does not misclassify the command's own list refresh as a stale successful link", async () => {
  const { createManualLinkStore } = await import("./forkMobileLinkForm.ts");
  const store = createManualLinkStore();
  store.open(target);
  const form = store.getSnapshot().form!;
  store.code(form.binding, "test");
  let original = true;
  const link = vi.fn(async () => {
    original = false;
    return true;
  });
  await store.submit(
    form.binding,
    () => true,
    link,
    () => original,
  );
  expect(store.getSnapshot()).toEqual({ form: null, busy: false, outcome: "linked" });
});
it("will not retry an uncertain outcome or retain its credential", async () => {
  const { createManualLinkStore } = await import("./forkMobileLinkForm.ts");
  const store = createManualLinkStore();
  store.open(target);
  const form = store.getSnapshot().form!;
  store.code(form.binding, "test");
  const link = vi.fn(async () => "unknown" as const);
  await store.submit(form.binding, () => true, link);
  await store.submit(form.binding, () => true, link);
  expect(link).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot()).toEqual({ form: null, busy: false, outcome: "unknown" });
});

it("invalidates an old dialog and aborts its command signal across a visibility loss", async () => {
  const { createManualLinkLifetime } = await import("./forkMobileLinkForm.ts");
  const lifetime = createManualLinkLifetime();
  const firstSignal = lifetime.signal();
  const first = lifetime.beginConfirmation()!;
  expect(lifetime.confirm(first)).toBe(true);
  expect(lifetime.confirm(first)).toBe(false);
  lifetime.invalidate();
  expect(firstSignal.aborted).toBe(true);
  expect(lifetime.owns(firstSignal)).toBe(false);
  const second = lifetime.beginConfirmation()!;
  expect(lifetime.confirm(first)).toBe(false);
  expect(lifetime.finish(first)).toBe(false);
  expect(lifetime.confirm(second)).toBe(true);
  expect(lifetime.finish(second)).toBe(true);
  lifetime.close();
  expect(lifetime.beginConfirmation()).toBeNull();
});
