import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { useNavigation } from "nitro-ui-navigation";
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
import { msg } from "gt-i18n";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { useMessages } from "../../i18n/messages.ts";
import { useIsFocused } from "../../lib/screenState.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { connectionAtomRuntime } from "../../connection/runtime.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { peerLinkEnvironment } from "../../state/peerLinks.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { environmentSession, useEnvironmentScope } from "../../state/server.ts";
import { LINK_ACCESS_CHOICES } from "../thread/LinkRequestCard.tsx";
import { GroupedSection, GroupedRow } from "../../ui/Grouped.tsx";
import { alert, confirm, showAlert } from "../../ui/uikit.ts";
import { ChoiceRow, FieldRow } from "./controls.tsx";

const quiet = { reportFailure: false, reportDefect: false } as const;
const foreground = () => currentAppState() === "active";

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
  const active = useSyncExternalStore(onAppStateChange, foreground);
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
  if (!focused || !navigation.isFocused() || !active || !canRead || !usableManualLinkSource(source))
    return null;
  return (
    <LinkControls
      key={`${environmentId}:${generation}:${source.sessionId ?? ""}:${canLink}:${canUnlink}`}
      environmentId={environmentId}
      source={source}
      sourceLabel={presentation?.entry.target.label ?? ""}
      canLink={canLink}
      canUnlink={canUnlink}
      visible={() => navigation.isFocused() && foreground()}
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
  const result = useAtomValue(listAtom);
  const refresh = useAtomRefresh(listAtom);
  const data = AsyncResult.isSuccess(result) ? result.value : null;
  const settled = AsyncResult.isSuccess(result) && !result.waiting;
  const failed = result._tag === "Failure";
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const links = data?.links ?? [];
  const machines = manualLinkMachines(environmentId, presentations, links);
  const [store] = useState(createManualLinkStore);
  const [initialSource] = useState(() => source);
  const { form, busy, outcome } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [forgetting, setForgetting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now);
  const mounted = useRef(false);
  const navigation = useNavigation();
  const [lifetime] = useState(createManualLinkLifetime);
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
    const offState = onAppStateChange((state) => {
      if (state !== "active") invalidate();
    });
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
    void confirm({
      title: m(msg`Forget ${{ label: link.label }}?`),
      message: m(msg`Agents on ${{ environment: sourceLabel }} stop working there.`),
      confirmText: m(msg("Forget")),
      destructive: true,
    })
      .then(async (confirmed) => {
        if (
          !confirmed ||
          !lifetime.confirm(token) ||
          !lifetime.owns(signal) ||
          !live() ||
          !appAtomRegistry.get(peerLinkEnvironment.unlink.permissionAtom(environmentId)) ||
          !currentLinks()?.some((row) => linkRelationshipKey(row) === linkRelationshipKey(link))
        )
          return;
        const unlinked = await runAtomCommand(
          appAtomRegistry,
          peerLinkEnvironment.unlink,
          { environmentId, input: { environmentId: link.environmentId } },
          { ...quiet, signal },
        );
        if (!lifetime.owns(signal) || !live()) return;
        if (unlinked._tag !== "Success" && isAtomCommandOutcomeUnknown(unlinked))
          alert(
            m(msg("Could not confirm the link was forgotten")),
            m(msg("The result is unknown. Refresh linked environments before trying again.")),
          );
        else if (unlinked._tag !== "Success")
          alert(
            m(msg("Could not forget the link")),
            m(msg("The action could not be completed. Try again.")),
          );
        else if (unlinked.value.removed && unlinked.value.endedThere !== true)
          alert(
            m(msg`${{ label: link.label }} did not answer`),
            m(
              msg`Revoke "T3 Code · …" in ${{ label: link.label }}'s Sharing & access to end the session there too.`,
            ),
          );
      })
      .catch(() => {
        if (lifetime.owns(signal) && live())
          alert(
            m(msg("Could not forget the link")),
            m(msg("The action could not be completed. Try again.")),
          );
      })
      .finally(finish);
  };
  const activeForm = canLink ? form : null;
  const accessLabel = (access: (typeof LINK_ACCESS_CHOICES)[number]["access"]) =>
    m(LINK_ACCESS_CHOICES.find((choice) => choice.access === access)?.label ?? access);
  return (
    <GroupedSection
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
      {failed ? (
        <GroupedRow
          title={m(msg("Could not load linked environments"))}
          onPress={() => {
            if (live()) {
              setNowMs(Date.now());
              refresh();
            }
          }}
        />
      ) : null}
      {data === null && !failed ? (
        <GroupedRow title={m(msg("Loading linked environments…"))} disabled />
      ) : null}
      {data ? (
        <GroupedRow
          title={m(msg("Refresh"))}
          disabled={busy || forgetting}
          onPress={() => {
            if (live()) {
              setNowMs(Date.now());
              refresh();
            }
          }}
        />
      ) : null}
      {links.map((link) => (
        <GroupedRow
          key={link.environmentId}
          title={link.label}
          subtitle={`${accessLabel(link.access)} · ${manualLinkHealth(link, nowMs) === "expired" ? m(msg("Expired")) : manualLinkHealth(link, nowMs) === "reachable" ? m(msg("Reachable")) : m(msg("Not answering right now."))}`}
          disabled={busy || forgetting || (!canLink && !canUnlink)}
          chevron
          onPress={() => {
            if (!live()) return;
            const signal = lifetime.signal();
            const actions = [
              ...(canLink ? [{ title: m(msg("Link again")), run: () => renew(link) }] : []),
              ...(canUnlink
                ? [
                    {
                      title: m(msg("Forget")),
                      style: "destructive" as const,
                      run: () => forget(link),
                    },
                  ]
                : []),
            ];
            void showAlert(link.label, link.urls.join("\n"), [
              { title: m(msg("Close")), style: "cancel" },
              ...actions,
            ]).then((choice) => {
              if (lifetime.owns(signal) && live()) actions[choice - 1]?.run();
            });
          }}
        />
      ))}
      {canLink && !activeForm ? (
        <GroupedRow
          icon="plus"
          title={m(msg("Link an environment"))}
          disabled={forgetting || !settled}
          onPress={openNew}
        />
      ) : null}
      {activeForm ? (
        <>
          {activeForm.target.renewsAt === null ? (
            <>
              {machines.map((machine) => (
                <ChoiceRow
                  key={machine.environmentId}
                  title={machine.label}
                  description={machine.environmentId}
                  selected={activeForm.target.expectedEnvironmentId === machine.environmentId}
                  disabled={busy}
                  onPress={() => {
                    if (
                      !linkAllowed() ||
                      store.getSnapshot().form?.instance !== activeForm.instance
                    )
                      return;
                    const rows = currentLinks();
                    if (rows === null) return;
                    const current = manualLinkMachines(
                      environmentId,
                      appAtomRegistry.get(environmentPresentations.presentationsAtom),
                      rows,
                    ).find((row) => row.environmentId === machine.environmentId);
                    if (current && manualMachineKey(current) === manualMachineKey(machine))
                      store.open(chooseManualMachine(environmentId, current));
                  }}
                />
              ))}
            </>
          ) : null}
          <FieldRow
            key={`address:${activeForm.instanceId}`}
            label={m(msg("Address"))}
            defaultValue={activeForm.target.urls[0] ?? ""}
            verbatim
            disabled={busy || activeForm.target.expectedEnvironmentId === null}
            onChange={(address) => {
              if (linkAllowed()) store.change(activeForm.instance, { urls: [address] });
            }}
          />
          {LINK_ACCESS_CHOICES.map((choice) => (
            <ChoiceRow
              key={choice.access}
              title={m(choice.label)}
              description={m(choice.description)}
              selected={activeForm.target.access === choice.access}
              disabled={busy}
              onPress={() => {
                if (linkAllowed() && store.getSnapshot().form?.binding === activeForm.binding)
                  store.change(activeForm.instance, { access: choice.access });
              }}
            />
          ))}
          <FieldRow
            key={`code:${activeForm.bindingId}`}
            label={m(msg("Pairing code"))}
            defaultValue={activeForm.code}
            secret
            disabled={
              busy || activeForm.key === null || activeForm.target.expectedEnvironmentId === null
            }
            onChange={(code) => {
              if (linkAllowed()) store.code(activeForm.binding, code);
            }}
          />
          <GroupedRow
            title={m(msg("Link"))}
            subtitle={
              activeForm.key === null
                ? undefined
                : m(
                    msg`The code is sent from ${{ environment: sourceLabel }} to ${{ destination: activeForm.target.urls.map(manualLinkOrigin).filter(Boolean).join(", ") }}. Check that it is your machine.`,
                  )
            }
            disabled={
              busy ||
              activeForm.key === null ||
              activeForm.target.expectedEnvironmentId === null ||
              activeForm.code.trim() === "" ||
              !settled ||
              forgetting
            }
            onPress={submit}
          />
          <GroupedRow
            title={m(msg("Cancel"))}
            disabled={busy}
            onPress={() => {
              if (live() && store.getSnapshot().form?.instance === activeForm.instance)
                store.close();
            }}
          />
        </>
      ) : null}
    </GroupedSection>
  );
}
