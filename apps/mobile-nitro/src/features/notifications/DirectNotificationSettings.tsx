import { msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { useState } from "react";

import { useMessages } from "../../i18n/messages.ts";
import { t3Platform } from "../../platform/native.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { showAlert } from "../../ui/uikit.ts";
import { ActionRow, Note, ToggleRow } from "../settings/controls.tsx";
import {
  setAndroidDirectNotificationPreference,
  setAndroidDirectSubagentPreference,
  useAndroidDirectNotificationSettings,
} from "./directNotifications.ts";

export function DirectNotificationSettings() {
  const m = useMessages();
  const { enabled, subagentAlerts, status } = useAndroidDirectNotificationSettings();
  const [updating, setUpdating] = useState(false);
  if (Platform.OS !== "android") return null;

  const changeEnabled = async (value: boolean) => {
    setUpdating(true);
    try {
      if (!(await setAndroidDirectNotificationPreference(value))) {
        await showAlert(
          m(msg("Notifications disabled")),
          m(msg("Allow notifications in Android Settings to receive direct server alerts.")),
        );
      }
    } catch {
      await showAlert(
        m(msg("Notifications unavailable")),
        m(msg("Could not change direct server notifications.")),
      );
    } finally {
      setUpdating(false);
    }
  };

  return (
    <GroupedSection title={m(msg("Paired servers"))}>
      <ToggleRow
        title={m(msg("Direct server notifications"))}
        description={m(msg("Receive alerts from paired private servers without T3 Connect."))}
        value={enabled}
        disabled={updating}
        onChange={(value) => void changeEnabled(value).catch(() => undefined)}
      />
      <ToggleRow
        title={m(msg("Notify on subagent completion"))}
        value={subagentAlerts}
        disabled={!enabled}
        onChange={setAndroidDirectSubagentPreference}
      />
      {enabled ? (
        <ActionRow
          icon="bolt.circle"
          title={m(msg("Battery optimization settings"))}
          onPress={() => t3Platform().openAndroidBatteryOptimizationSettings()}
        />
      ) : null}
      {enabled && status ? <Note>{status}</Note> : null}
    </GroupedSection>
  );
}
