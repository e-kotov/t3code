import { useAtomValue } from "@effect/atom-react";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { AuthAccessReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PeerLinkSummary } from "@t3tools/contracts/peerLink";
import {
  createManualLinkStore,
  createManualLinkLifetime,
  manualLinkOrigin,
  sameManualLinkSource,
  usableManualLinkSource,
} from "@t3tools/client-runtime/fork-mobile-link-form";
import {
  chooseManualMachine,
  linkRelationshipKey,
  manualLinkMachines,
  manualLinkHealth,
  manualMachineKey,
  manualLinkSourceState,
  newManualLinkTarget,
  renewManualLinkTarget,
  validManualMachine,
  validRenewal,
} from "@t3tools/client-runtime/fork-mobile-link-management";
import {
  environmentSessionGenerationAtom,
  isAtomCommandOutcomeUnknown,
  runAtomCommand,
} from "@t3tools/client-runtime/state/runtime";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Option from "effect/Option";
import { msg, useMessages } from "gt-react-native";
import { use, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListRow } from "../../components/ui/ListRow";
import { connectionAtomRuntime } from "../../connection/runtime";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";
import { appAtomRegistry } from "../../state/atom-registry";
import { peerLinkEnvironment } from "../../state/peerLinks";
import { environmentPresentations } from "../../state/presentation";
import { useEnvironmentQuery } from "../../state/query";
import { environmentSession, useEnvironmentScope } from "../../state/session";
import { LINK_ACCESS_CHOICES } from "../threads/LinkRequestCard";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSelectRow } from "./components/SettingsSelectRow";

const quiet = { reportFailure: false, reportDefect: false } as const;
const observeAppState = (changed: () => void) => {
  const subscription = AppState.addEventListener("change", changed);
  return () => subscription.remove();
};
const foreground = () => AppState.currentState === "active";

function readSource(environmentId: EnvironmentId) {
  const session = appAtomRegistry.get(environmentSession.sessionStateAtom(environmentId));
  const transport = appAtomRegistry.get(environmentSession.transportSessionAtom(environmentId));
  return manualLinkSourceState({
    presentation: appAtomRegistry.get(environmentPresentations.presentationAtom(environmentId)),
    session: AsyncResult.isSuccess(session) && !session.waiting ? session.value : null,
    // The transport atom is a live stream; emitted sessions are Success(waiting: true).
    transport: AsyncResult.isSuccess(transport) ? Option.getOrNull(transport.value) : null,
    generation: appAtomRegistry.get(
      environmentSessionGenerationAtom(connectionAtomRuntime, environmentId),
    ),
  });
}

export function ForkLinkedEnvironmentsSection({
  environmentId,
}: {
  readonly environmentId: EnvironmentId;
}) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const tab = use(NativeWorkspaceTabActivityContext);
  const active = useSyncExternalStore(observeAppState, foreground);
  const presentation = useAtomValue(environmentPresentations.presentationAtom(environmentId));
  const session = useAtomValue(environmentSession.sessionStateAtom(environmentId));
  const connection = useAtomValue(environmentSession.transportSessionAtom(environmentId));
  const generation = useAtomValue(
    environmentSessionGenerationAtom(connectionAtomRuntime, environmentId),
  );
  const canRead = useEnvironmentScope(environmentId, AuthAccessReadScope);
  const canLink = useAtomValue(peerLinkEnvironment.link.permissionAtom(environmentId));
  const canUnlink = useAtomValue(peerLinkEnvironment.unlink.permissionAtom(environmentId));
  const source = manualLinkSourceState({
    presentation,
    session: AsyncResult.isSuccess(session) && !session.waiting ? session.value : null,
    transport: AsyncResult.isSuccess(connection) ? Option.getOrNull(connection.value) : null,
    generation,
  });
  if (!focused || !active || tab?.active === false || !canRead || !usableManualLinkSource(source))
    return null;
  return (
    <LinkControls
      key={`${environmentId}:${generation}:${source.sessionId ?? ""}:${canLink}:${canUnlink}`}
      environmentId={environmentId}
      source={source}
      sourceLabel={presentation?.entry.target.label ?? ""}
      canLink={canLink}
      canUnlink={canUnlink}
      visible={() => navigation.isFocused() && (tab?.isActive() ?? true) && foreground()}
    />
  );
}

function LinkControls(props: {
  readonly environmentId: EnvironmentId;
  readonly source: ReturnType<typeof readSource>;
  readonly sourceLabel: string;
  readonly canLink: boolean;
  readonly canUnlink: boolean;
  readonly visible: () => boolean;
}) {
  const { environmentId, source, sourceLabel, canLink, canUnlink } = props;
  const m = useMessages();
  const listAtom = peerLinkEnvironment.list({ environmentId, input: {} });
  const query = useEnvironmentQuery(listAtom);
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const links = query.data?.links ?? [];
  const machines = manualLinkMachines(environmentId, presentations, links);
  const [store] = useState(createManualLinkStore);
  const [initialSource] = useState(() => source);
  const { form, busy, outcome } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [forgetting, setForgetting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now);
  const mounted = useRef(false);
  const navigation = useNavigation();
  const [lifetime] = useState(createManualLinkLifetime);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds native focus, foreground, and registry listeners; aborts the scoped action when their lifetime ends
  useLayoutEffect(() => {
    mounted.current = true;
    lifetime.invalidate();
    const invalidate = () => {
      lifetime.invalidate();
      store.close();
      setForgetting(false);
    };
    const offBlur = navigation.addListener("blur", invalidate);
    const checkScope = () => {
      if (
        !sameManualLinkSource(initialSource, readSource(environmentId)) ||
        (canLink && !appAtomRegistry.get(peerLinkEnvironment.link.permissionAtom(environmentId))) ||
        (canUnlink &&
          !appAtomRegistry.get(peerLinkEnvironment.unlink.permissionAtom(environmentId)))
      )
        invalidate();
    };
    const checkTarget = () => {
      const current = store.getSnapshot();
      const target = current.form?.target;
      if (current.busy || target === undefined || target.expectedEnvironmentId === null) return;
      const list = appAtomRegistry.get(listAtom);
      if (
        list._tag === "Failure" ||
        (AsyncResult.isSuccess(list) &&
          (!validRenewal(target, list.value.links) ||
            !validManualMachine(
              target,
              manualLinkMachines(
                environmentId,
                appAtomRegistry.get(environmentPresentations.presentationsAtom),
                list.value.links,
              ),
            )))
      ) {
        if (current.form !== null) store.invalidate(current.form.binding);
      }
    };
    const unsubs = [
      appAtomRegistry.subscribe(environmentPresentations.presentationsAtom, checkTarget),
      appAtomRegistry.subscribe(listAtom, checkTarget),
      appAtomRegistry.subscribe(
        environmentSessionGenerationAtom(connectionAtomRuntime, environmentId),
        checkScope,
      ),
      appAtomRegistry.subscribe(environmentSession.sessionStateAtom(environmentId), checkScope),
      appAtomRegistry.subscribe(environmentSession.transportSessionAtom(environmentId), checkScope),
      appAtomRegistry.subscribe(
        environmentPresentations.presentationAtom(environmentId),
        checkScope,
      ),
      appAtomRegistry.subscribe(peerLinkEnvironment.link.permissionAtom(environmentId), checkScope),
      appAtomRegistry.subscribe(
        peerLinkEnvironment.unlink.permissionAtom(environmentId),
        checkScope,
      ),
    ];
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") invalidate();
    });
    const offState = () => appState.remove();
    return () => {
      mounted.current = false;
      lifetime.close();
      offBlur();
      offState();
      for (const unsubscribe of unsubs) unsubscribe();
      store.close();
    };
  }, [store, lifetime, navigation, environmentId, initialSource, canLink, canUnlink, listAtom]);
  const live = () =>
    mounted.current &&
    props.visible() &&
    sameManualLinkSource(initialSource, readSource(environmentId));
  const currentLinks = () => {
    const result = appAtomRegistry.get(listAtom);
    return AsyncResult.isSuccess(result) && !result.waiting ? result.value.links : null;
  };
  const linkAllowed = () =>
    live() && appAtomRegistry.get(peerLinkEnvironment.link.permissionAtom(environmentId));
  const openNew = () => {
    if (linkAllowed() && !lifetime.isConfirming() && !store.getSnapshot().busy)
      store.open(newManualLinkTarget(environmentId));
  };
  const renew = (link: PeerLinkSummary) => {
    if (
      linkAllowed() &&
      !lifetime.isConfirming() &&
      !store.getSnapshot().busy &&
      currentLinks()?.some((row) => linkRelationshipKey(row) === linkRelationshipKey(link))
    )
      store.open(renewManualLinkTarget(environmentId, link));
  };
  const submit = () => {
    if (!form || lifetime.isConfirming()) return;
    const signal = lifetime.signal();
    const current = () => {
      const rows = currentLinks();
      return (
        lifetime.owns(signal) &&
        linkAllowed() &&
        rows !== null &&
        validRenewal(form.target, rows) &&
        validManualMachine(
          form.target,
          manualLinkMachines(
            environmentId,
            appAtomRegistry.get(environmentPresentations.presentationsAtom),
            rows,
          ),
        )
      );
    };
    if (!current()) {
      store.invalidate(form.binding);
      return;
    }
    void store.submit(
      form.binding,
      () => lifetime.owns(signal) && linkAllowed(),
      async (sourceId, input) => {
        const result = await runAtomCommand(
          appAtomRegistry,
          peerLinkEnvironment.link,
          { environmentId: sourceId, input },
          { ...quiet, signal },
        );
        return result._tag === "Success"
          ? true
          : isAtomCommandOutcomeUnknown(result)
            ? "unknown"
            : false;
      },
      current,
    );
  };
  const forget = (link: PeerLinkSummary) => {
    if (
      lifetime.isConfirming() ||
      store.getSnapshot().busy ||
      !live() ||
      !appAtomRegistry.get(peerLinkEnvironment.unlink.permissionAtom(environmentId))
    )
      return;
    const token = lifetime.beginConfirmation();
    if (token === null) return;
    setForgetting(true);
    const signal = lifetime.signal();
    const finish = () => {
      if (lifetime.finish(token) && mounted.current) setForgetting(false);
    };
    const cancel = () => {
      if (lifetime.cancel(token) && mounted.current) setForgetting(false);
    };
    try {
      void Promise.resolve(
        Dialog.confirm({
          title: m(msg`Forget ${{ label: link.label }}?`),
          message: m(msg`Agents on ${{ environment: sourceLabel }} stop working there.`),
          confirmText: m(msg("Forget")),
          destructive: true,
          onCancel: cancel,
          onConfirm: () => {
            if (!lifetime.confirm(token)) return;
            if (
              !lifetime.owns(signal) ||
              !live() ||
              !appAtomRegistry.get(peerLinkEnvironment.unlink.permissionAtom(environmentId)) ||
              !currentLinks()?.some((row) => linkRelationshipKey(row) === linkRelationshipKey(link))
            ) {
              finish();
              return;
            }
            void runAtomCommand(
              appAtomRegistry,
              peerLinkEnvironment.unlink,
              { environmentId, input: { environmentId: link.environmentId } },
              { ...quiet, signal },
            )
              .then((result) => {
                if (lifetime.owns(signal) && live()) {
                  if (result._tag !== "Success" && isAtomCommandOutcomeUnknown(result))
                    Dialog.alert(
                      m(msg("Could not confirm the link was forgotten")),
                      m(
                        msg(
                          "The result is unknown. Refresh linked environments before trying again.",
                        ),
                      ),
                    );
                  else if (result._tag !== "Success")
                    Dialog.alert(m(msg("Could not forget the link")));
                  else if (result.value.removed && result.value.endedThere !== true)
                    Dialog.alert(
                      m(msg`${{ label: link.label }} did not answer`),
                      m(
                        msg`Revoke "T3 Code · …" in ${{ label: link.label }}'s Sharing & access to end the session there too.`,
                      ),
                    );
                }
              })
              .finally(finish);
          },
        }),
      ).catch(cancel);
    } catch {
      cancel();
    }
  };
  const activeForm = canLink ? form : null;
  const accessLabel = (access: (typeof LINK_ACCESS_CHOICES)[number]["access"]) =>
    m(LINK_ACCESS_CHOICES.find((choice) => choice.access === access)?.label ?? access);
  return (
    <SettingsSection
      title={m(msg("Linked environments"))}
      footer={m(msg`Agents on ${{ environment: sourceLabel }} can work with threads there.`)}
      problem={
        outcome === "unknown"
          ? m(msg("The result is unknown. Refresh linked environments before trying again."))
          : outcome === "failed" || outcome === "stale"
            ? m(msg("The action could not be completed. Try again."))
            : undefined
      }
    >
      {query.error ? (
        <ListActionRow
          label={m(msg("Could not load linked environments"))}
          onPress={() => {
            if (live()) {
              setNowMs(Date.now());
              query.refresh();
            }
          }}
        />
      ) : null}
      {query.data === null && !query.error ? (
        <ListActionRow
          label={m(msg("Loading linked environments…"))}
          loading
          onPress={() => undefined}
        />
      ) : null}
      {query.data ? (
        <ListActionRow
          label={m(msg("Refresh"))}
          disabled={busy || forgetting}
          onPress={() => {
            if (live()) {
              setNowMs(Date.now());
              query.refresh();
            }
          }}
        />
      ) : null}
      {links.map((link) => (
        <ListRow
          key={link.environmentId}
          label={link.label}
          description={`${accessLabel(link.access)} · ${manualLinkHealth(link, nowMs) === "expired" ? m(msg("Expired")) : manualLinkHealth(link, nowMs) === "reachable" ? m(msg("Reachable")) : m(msg("Not answering right now."))}`}
          disabled={busy || forgetting || (!canLink && !canUnlink)}
          onPress={() => {
            if (!live()) return;
            const signal = lifetime.signal();
            Dialog.alert(link.label, link.urls.join("\n"), [
              { text: m(msg("Close")), style: "cancel" },
              ...(canLink
                ? [
                    {
                      text: m(msg("Link again")),
                      onPress: () => {
                        if (lifetime.owns(signal)) renew(link);
                      },
                    },
                  ]
                : []),
              ...(canUnlink
                ? [
                    {
                      text: m(msg("Forget")),
                      style: "destructive" as const,
                      onPress: () => {
                        if (lifetime.owns(signal)) forget(link);
                      },
                    },
                  ]
                : []),
            ]);
          }}
        />
      ))}
      {canLink && !activeForm ? (
        <ListRow
          icon="plus"
          label={m(msg("Link an environment"))}
          disabled={forgetting || query.successResult === null}
          onPress={openNew}
        />
      ) : null}
      {activeForm ? (
        <>
          {activeForm.target.renewsAt === null ? (
            <SettingsSelectRow
              label={m(msg("Environment"))}
              value={activeForm.target.expectedLabel ?? m(msg("Choose an environment"))}
              actions={
                busy
                  ? []
                  : machines.map((machine) => ({
                      id: machine.environmentId,
                      title: `${machine.label} (${machine.environmentId})`,
                    }))
              }
              onSelect={(id) => {
                if (!linkAllowed() || store.getSnapshot().form?.instance !== activeForm.instance)
                  return;
                const rows = currentLinks();
                if (rows === null) return;
                {
                  const machine = manualLinkMachines(
                    environmentId,
                    appAtomRegistry.get(environmentPresentations.presentationsAtom),
                    rows,
                  ).find((row) => row.environmentId === id);
                  const shown = machines.find((row) => row.environmentId === id);
                  if (machine && shown && manualMachineKey(machine) === manualMachineKey(shown))
                    store.open(chooseManualMachine(environmentId, machine));
                }
              }}
            />
          ) : null}
          <ListInputRow
            key={`address:${activeForm.instanceId}`}
            label={m(msg("Address"))}
            value={activeForm.target.urls[0] ?? ""}
            keyboard="url"
            disabled={busy || activeForm.target.expectedEnvironmentId === null}
            onChangeText={(address) => {
              if (linkAllowed()) store.change(activeForm.instance, { urls: [address] });
            }}
          />
          <SettingsSelectRow
            label={m(msg("Access"))}
            value={accessLabel(activeForm.target.access)}
            actions={
              busy
                ? []
                : LINK_ACCESS_CHOICES.map((choice) => ({
                    id: choice.access,
                    title: m(choice.label),
                  }))
            }
            onSelect={(id) => {
              const choice = LINK_ACCESS_CHOICES.find((item) => item.access === id);
              if (
                linkAllowed() &&
                choice &&
                store.getSnapshot().form?.binding === activeForm.binding
              )
                store.change(activeForm.instance, { access: choice.access });
            }}
          />
          <ListInputRow
            key={`code:${activeForm.bindingId}`}
            label={m(msg("Pairing code"))}
            value={activeForm.code}
            keyboard="verbatim"
            secret
            disabled={
              busy || activeForm.key === null || activeForm.target.expectedEnvironmentId === null
            }
            onChangeText={(code) => {
              if (linkAllowed()) store.code(activeForm.binding, code);
            }}
          />
          <ListActionRow
            label={m(msg("Link"))}
            description={
              activeForm.key === null
                ? undefined
                : m(
                    msg`The code is sent from ${{ environment: sourceLabel }} to ${{ destination: activeForm.target.urls.map(manualLinkOrigin).filter(Boolean).join(", ") }}. Check that it is your machine.`,
                  )
            }
            loading={busy}
            disabled={
              activeForm.key === null ||
              activeForm.code.trim() === "" ||
              query.successResult === null ||
              forgetting
            }
            onPress={submit}
          />
          <ListActionRow
            label={m(msg("Cancel"))}
            disabled={busy}
            onPress={() => {
              if (live() && store.getSnapshot().form?.instance === activeForm.instance)
                store.close();
            }}
          />
        </>
      ) : null}
    </SettingsSection>
  );
}
