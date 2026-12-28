import { type M, mSource, msg } from "gt-react";
import {
  showThreadReferenceContextMenu,
  type ReferenceThread,
  type StartReferencedThread,
} from "./threadReferenceContextMenu";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import type { ContextMenuItem, ContextMenuSource } from "@t3tools/contracts/ipc";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  cachePolicyChoices,
  cachePolicyDriver,
  supportsThreadCachePolicy,
  threadCachePolicy,
  threadCacheMenuMode,
  visibleThreadCachePolicy,
} from "@t3tools/shared/threadCachePolicy";
import { supportsNeonCacheWarming } from "@t3tools/shared/cacheHud";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { serverEnvironment } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { readLocalApi } from "../localApi";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

async function showCachePolicyMenu<T extends string>(
  thread: CacheThread,
  items: readonly ContextMenuItem<T>[],
  position?: { x: number; y: number },
  source?: ContextMenuSource,
  m: M = mSource,
  options?: { minWidth: number },
): Promise<T | null> {
  const api = readLocalApi();
  if (!api) return null;
  const settings = appAtomRegistry.get(serverEnvironment.settingsValueAtom(thread.environmentId));
  if (!settings) return api.contextMenu.show(items, position, source, options);
  const config =
    settings.machineIdlePolicy === undefined
      ? undefined
      : appAtomRegistry.get(serverEnvironment.configValueAtom(thread.environmentId));
  const mode = threadCacheMenuMode(settings, config?.environment.capabilities);
  if (mode === "hidden") return api.contextMenu.show(items, position, source, options);
  const machine = mode === "machine";
  const driver = cachePolicyDriver(
    settings,
    thread.modelSelection.instanceId,
    thread.cacheHud?.driver,
  );
  const neonCacheWarming =
    driver === "antigravity" &&
    supportsNeonCacheWarming(
      appAtomRegistry.get(serverEnvironment.configValueAtom(thread.environmentId)),
    );
  if (!supportsThreadCachePolicy(driver, thread.modelSelection.model, neonCacheWarming, machine))
    return api.contextMenu.show(items, position, source, options);
  const policy = visibleThreadCachePolicy(threadCachePolicy(settings, thread.id), machine);
  const canWrite = readEnvironmentScope(thread.environmentId, AuthSettingsWriteScope);
  const choices = cachePolicyChoices(driver, machine);
  const selected = await api.contextMenu.show<string>(
    [
      ...items,
      {
        id: "cache-policy",
        label: m(msg("Idle cache policy")),
        icon: "memory-stick",
        children: choices.map((choice) => ({
          id: `cache-policy:${choice.value}`,
          label: choice.label,
          checked: policy === choice.value,
          disabled: !canWrite,
        })),
      },
    ],
    position,
    source,
    options,
  );
  if (selected === null) return null;
  const choice = choices.find((entry) => selected === `cache-policy:${entry.value}`);
  if (!choice) return selected as T;
  if (canWrite)
    await runAtomCommand(
      appAtomRegistry,
      serverEnvironment.updateSettings,
      {
        environmentId: thread.environmentId,
        input: { patch: { threadCachePolicies: { [thread.id]: choice.value } } },
      },
      { label: "thread idle cache policy" },
    );
  return null;
}

export function showThreadCachePolicyMenu<T extends string>(
  thread: CacheThread & Partial<ReferenceThread>,
  items: readonly ContextMenuItem<T>[],
  position?: { x: number; y: number },
  start?: StartReferencedThread,
  source?: ContextMenuSource,
  m: M = mSource,
  options?: { minWidth: number },
): Promise<T | null> {
  if (start && thread.projectId && thread.title !== undefined) {
    return showThreadReferenceContextMenu(
      {
        ...thread,
        projectId: thread.projectId,
        title: thread.title,
        branch: thread.branch ?? null,
        worktreePath: thread.worktreePath ?? null,
      },
      items,
      position,
      start,
      (menu, location) => showCachePolicyMenu(thread, menu, location, source, m, options),
      m,
    );
  }
  return showCachePolicyMenu(thread, items, position, source, m, options);
}
