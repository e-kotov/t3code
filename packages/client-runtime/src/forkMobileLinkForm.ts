import type { AuthMcpClientAccess } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PeerLinkCreateInput } from "@t3tools/contracts/peerLink";

export interface ManualLinkTarget {
  readonly sourceEnvironmentId: EnvironmentId;
  readonly expectedEnvironmentId: EnvironmentId | null;
  readonly expectedLabel: string | null;
  readonly urls: ReadonlyArray<string>;
  readonly access: AuthMcpClientAccess;
  readonly renewsAt: string | null;
  readonly knownKey?: string;
}

export function manualLinkOrigin(address: string): string | null {
  const input = address.trim();
  if (!/^https?:\/\/[^/?#@]+\/?$/i.test(input) || /[\s\u0000-\u001f\u007f\\]/u.test(input))
    return null;
  try {
    const url = new URL(input);
    if (
      !url.hostname ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

function origins(target: ManualLinkTarget): ReadonlyArray<string> | null {
  if (
    target.expectedEnvironmentId === null ||
    target.sourceEnvironmentId === target.expectedEnvironmentId ||
    target.urls.length === 0
  )
    return null;
  const values = target.urls.map(manualLinkOrigin);
  return values.some((value) => value === null)
    ? null
    : [...new Set(values.filter((value): value is string => value !== null))];
}

export function manualLinkTargetKey(target: ManualLinkTarget): string | null {
  const urls = origins(target);
  return urls === null
    ? null
    : JSON.stringify([
        target.sourceEnvironmentId,
        target.expectedEnvironmentId,
        target.expectedLabel,
        urls,
        target.access,
        target.renewsAt,
        target.knownKey,
      ]);
}

export function manualLinkInput(
  target: ManualLinkTarget,
  code: string,
): PeerLinkCreateInput | null {
  const urls = origins(target);
  if (urls === null) return null;
  const [url, ...alternateUrls] = urls;
  if (!url || code.trim() === "") return null;
  return {
    url,
    ...(alternateUrls.length > 0 ? { alternateUrls } : {}),
    ...(target.expectedEnvironmentId === null
      ? {}
      : {
          expectedEnvironmentId: target.expectedEnvironmentId,
          ...(target.expectedLabel?.trim() ? { expectedLabel: target.expectedLabel.trim() } : {}),
        }),
    pairingCode: code.trim(),
    access: target.access,
  };
}

export interface ManualLinkForm {
  readonly target: ManualLinkTarget;
  readonly key: string | null;
  readonly binding: object;
  readonly instance: object;
  readonly instanceId: number;
  readonly bindingId: number;
  readonly code: string;
}

let nextBindingId = 0;
export function newManualLinkForm(target: ManualLinkTarget): ManualLinkForm {
  const id = ++nextBindingId;
  return {
    target,
    key: manualLinkTargetKey(target),
    binding: {},
    instance: {},
    instanceId: id,
    bindingId: id,
    code: "",
  };
}

/** A code only belongs to the exact form instance where it was entered. */
export function updateManualLinkForm(
  form: ManualLinkForm,
  target: ManualLinkTarget,
): ManualLinkForm {
  const key = manualLinkTargetKey(target);
  return key !== null && key === form.key
    ? { ...form, target }
    : { ...newManualLinkForm(target), instance: form.instance, instanceId: form.instanceId };
}

export function enterManualLinkCode(
  form: ManualLinkForm,
  binding: object,
  code: string,
): ManualLinkForm {
  return form.key !== null && binding === form.binding ? { ...form, code } : form;
}

export type ManualLinkResult = "linked" | "stale" | "failed" | "unknown";
export async function executeManualLink(input: {
  readonly form: ManualLinkForm;
  readonly stillCurrent: () => boolean;
  readonly mayDispatch?: () => boolean;
  readonly link: (
    source: EnvironmentId,
    payload: PeerLinkCreateInput,
  ) => Promise<boolean | "unknown">;
}): Promise<ManualLinkResult> {
  if (
    !input.stillCurrent() ||
    input.mayDispatch?.() === false ||
    input.form.key !== manualLinkTargetKey(input.form.target)
  )
    return "stale";
  const payload = manualLinkInput(input.form.target, input.form.code);
  if (!payload) return "failed";
  try {
    const linked = await input.link(input.form.target.sourceEnvironmentId, payload);
    return !input.stillCurrent()
      ? "stale"
      : linked === "unknown"
        ? "unknown"
        : linked
          ? "linked"
          : "failed";
  } catch {
    return input.stillCurrent() ? "failed" : "stale";
  }
}

export interface ManualLinkStoreSnapshot {
  readonly form: ManualLinkForm | null;
  readonly busy: boolean;
  readonly outcome: ManualLinkResult | null;
}

/** Each mounted settings detail owns one store; delayed callbacks cannot change a newer form. */
export function createManualLinkStore() {
  let snapshot: ManualLinkStoreSnapshot = { form: null, busy: false, outcome: null };
  const listeners = new Set<() => void>();
  const set = (next: ManualLinkStoreSnapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(target: ManualLinkTarget) {
      if (!snapshot.busy) set({ form: newManualLinkForm(target), busy: false, outcome: null });
    },
    close() {
      set({ form: null, busy: false, outcome: null });
    },
    invalidate(binding: object) {
      if (!snapshot.busy && snapshot.form?.binding === binding)
        set({ form: null, busy: false, outcome: "stale" });
    },
    change(instance: object, patch: Partial<Pick<ManualLinkTarget, "urls" | "access">>) {
      if (snapshot.busy || snapshot.form?.instance !== instance) return;
      set({
        ...snapshot,
        form: updateManualLinkForm(snapshot.form, { ...snapshot.form.target, ...patch }),
        outcome: null,
      });
    },
    code(binding: object, code: string) {
      if (snapshot.busy || snapshot.form?.binding !== binding) return;
      set({ ...snapshot, form: enterManualLinkCode(snapshot.form, binding, code), outcome: null });
    },
    async submit(
      binding: object,
      stillCurrent: () => boolean,
      link: Parameters<typeof executeManualLink>[0]["link"],
      mayDispatch?: () => boolean,
    ) {
      const form = snapshot.form;
      if (
        snapshot.busy ||
        form?.binding !== binding ||
        !stillCurrent() ||
        mayDispatch?.() === false
      )
        return;
      set({ ...snapshot, busy: true, outcome: null });
      const current = () => snapshot.form === form && stillCurrent();
      const outcome = await executeManualLink({
        form,
        stillCurrent: current,
        link,
        ...(mayDispatch === undefined ? {} : { mayDispatch }),
      });
      if (snapshot.form !== form) return;
      set({
        form: outcome !== "failed" ? null : newManualLinkForm(form.target),
        busy: false,
        outcome,
      });
    },
  };
}

export interface ManualLinkSourceState {
  readonly enabled: boolean;
  readonly connected: boolean;
  readonly supported: boolean;
  readonly allowed: boolean;
  readonly sessionId: string | null;
  readonly generation: number;
  readonly transport: object | null;
}

export function usableManualLinkSource(state: ManualLinkSourceState): boolean {
  return (
    state.enabled && state.connected && state.supported && state.allowed && state.transport !== null
  );
}

export function sameManualLinkSource(
  expected: ManualLinkSourceState,
  current: ManualLinkSourceState,
): boolean {
  return (
    usableManualLinkSource(expected) &&
    usableManualLinkSource(current) &&
    expected.transport === current.transport &&
    expected.sessionId === current.sessionId &&
    expected.generation === current.generation
  );
}

/** A screen-local lifetime and one-shot confirmation token; no commands survive invalidation. */
export function createManualLinkLifetime() {
  let controller = new AbortController();
  let confirmation: object | null = null;
  let confirmed = false;
  const invalidate = () => {
    controller.abort();
    controller = new AbortController();
    confirmation = null;
    confirmed = false;
  };
  return {
    signal: () => controller.signal,
    owns: (signal: AbortSignal) => controller.signal === signal && !signal.aborted,
    invalidate,
    close() {
      invalidate();
      controller.abort();
    },
    isConfirming: () => confirmation !== null,
    beginConfirmation() {
      if (controller.signal.aborted || confirmation !== null) return null;
      confirmation = {};
      confirmed = false;
      return confirmation;
    },
    confirm(token: object) {
      if (confirmation !== token || confirmed || controller.signal.aborted) return false;
      confirmed = true;
      return true;
    },
    cancel(token: object) {
      if (confirmation !== token || confirmed) return false;
      confirmation = null;
      return true;
    },
    finish(token: object) {
      if (confirmation !== token) return false;
      confirmation = null;
      confirmed = false;
      return true;
    },
  };
}
