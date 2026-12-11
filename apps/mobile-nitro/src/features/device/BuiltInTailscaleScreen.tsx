import { msg } from "gt-i18n";
import { useEffect, useState } from "react";

import { useMessages } from "../../i18n/messages.ts";
import { useIsFocused } from "../../lib/screenState.ts";
import { openUrl } from "../../platform/native.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import {
  ActionRow,
  ChoiceRow,
  ConfirmRow,
  Note,
  SettingsPage,
  TextBlock,
  ToggleRow,
} from "../settings/controls.tsx";
import {
  builtInTailnetController as tailnet,
  useBuiltInTailnet,
  useBuiltInTailnetStatusPolling,
} from "./builtInTailnet.ts";
import {
  BUILT_IN_TAILNET_POSITION_CHOICES,
  describeBuiltInTailnetStatus,
} from "./builtInTailnetPresentation.ts";

/** apps/mobile's Built-in Tailscale page: the embedded node, its route position, phone sharing. */
export function BuiltInTailscaleScreen() {
  const m = useMessages();
  const focused = useIsFocused();
  const { enabled, position, signedIn, status, error, phoneShare } = useBuiltInTailnet();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [logs, setLogs] = useState<ReadonlyArray<string> | null>(null);
  useBuiltInTailnetStatusPolling(focused);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Synchronize completion of the native sign-in flow.
  useEffect(() => {
    if (status?.state === "running") tailnet.endSignIn();
  }, [status?.state]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Clear the sign-in guard when this screen unmounts.
  useEffect(() => tailnet.endSignIn, []);

  const run = async (work: () => Promise<void> | void) => {
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  if (!tailnet.isAvailable()) {
    return (
      <SettingsPage>
        <Note>{m(msg("Built-in Tailscale is not part of this app build."))}</Note>
      </SettingsPage>
    );
  }

  const running = status?.state === "running";
  return (
    <SettingsPage>
      <GroupedSection key="enabled">
        <ToggleRow
          title={m(msg("Built-in Tailscale"))}
          description={m(
            msg(
              "Reach servers on your tailnet without the Tailscale app. Other apps and VPNs are not affected.",
            ),
          )}
          value={enabled}
          onChange={(value) => tailnet.setConfig(value, position)}
        />
      </GroupedSection>
      <GroupedSection key="share" title={m(msg("Remote access to this phone"))}>
        <ToggleRow
          title={m(msg("Share this phone on Tailscale"))}
          description={m(
            msg`${{ status: phoneShare.status }}. Starts the phone T3 server and stays on until stopped.`,
          )}
          value={phoneShare.enabled}
          disabled={!phoneShare.enabled && (!enabled || !signedIn)}
          onChange={(value) => void run(() => tailnet.setPhoneSharing(value))}
        />
      </GroupedSection>
      <GroupedSection
        key="position"
        title={m(msg("Position among saved routes"))}
        footer={m(
          msg(
            "Order the saved routes, such as your SSH tunnel and the Tailscale app address, under Environments.",
          ),
        )}
      >
        {BUILT_IN_TAILNET_POSITION_CHOICES.map((option) => (
          <ChoiceRow
            key={option.value}
            title={m(option.label)}
            description={m(option.description)}
            selected={position === option.value}
            disabled={!enabled}
            onPress={() => tailnet.setConfig(enabled, option.value)}
          />
        ))}
      </GroupedSection>
      <GroupedSection
        key="account"
        title={m(msg("Tailscale account"))}
        footer={failure ?? error ?? undefined}
      >
        {running ? (
          <ActionRow
            key="disconnect"
            icon="stop.fill"
            title={m(msg("Disconnect now"))}
            disabled={busy}
            onPress={() => void run(tailnet.stop)}
          />
        ) : (
          <ActionRow
            key="sign-in"
            icon="person.crop.circle"
            title={
              status?.state === "needs-login"
                ? m(msg("Sign in to Tailscale"))
                : m(msg("Connect or sign in"))
            }
            busy={busy}
            disabled={!enabled}
            onPress={() =>
              void run(async () => {
                const url = await tailnet.beginSignIn();
                if (url !== null) openUrl(url);
              })
            }
          />
        )}
        {running ? (
          <ConfirmRow
            key="sign-out"
            icon="person.fill.xmark"
            title={m(msg("Sign out"))}
            confirmTitle={m(msg("Sign out"))}
            destructive
            disabled={busy}
            onConfirm={() => void run(tailnet.signOut)}
          />
        ) : null}
        <ActionRow
          key="log"
          icon="doc.text"
          title={logs === null ? m(msg("Show recent log")) : m(msg("Hide log"))}
          onPress={() => (logs === null ? void tailnet.logs().then(setLogs) : setLogs(null))}
        />
      </GroupedSection>
      <Note key="status">{describeBuiltInTailnetStatus(status, signedIn, m)}</Note>
      <Note key="about">
        {m(
          msg(
            "Built-in Tailscale signs in as its own device. It stays active for phone sharing and direct notifications; otherwise it stops when T3 is in the background or after five idle minutes. Phone sharing exposes only this phone's T3 server to your tailnet and requires T3 pairing.",
          ),
        )}
      </Note>
      {logs === null ? null : (
        <GroupedSection key="logs">
          <TextBlock lines={[logs.slice(-60).join("\n") || m(msg("No log lines yet."))]} />
        </GroupedSection>
      )}
    </SettingsPage>
  );
}
