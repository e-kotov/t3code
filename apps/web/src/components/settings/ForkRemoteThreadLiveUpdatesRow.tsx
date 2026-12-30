import { useGT } from "gt-react";

import { updateClientSettings, useClientSettings } from "~/hooks/useSettings";
import { Switch } from "../ui/switch";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

export function ForkRemoteThreadLiveUpdatesRow() {
  if (typeof window === "undefined" || window.desktopBridge === undefined) return null;
  return <RemoteThreadLiveUpdatesControl />;
}

function RemoteThreadLiveUpdatesControl() {
  const searchableSetting = useSearchableSetting();
  const enabled = useClientSettings((settings) => settings.remoteThreadLiveUpdatesEnabled);
  const gt = useGT();
  return (
    <SettingsRow
      {...searchableSetting("remote-thread-live-updates")}
      devicePreference
      description={gt`Keep running threads on connected remote machines up to date in the background. Uses more network data and memory on this desktop.`}
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(checked) =>
            void updateClientSettings({ remoteThreadLiveUpdatesEnabled: Boolean(checked) })
          }
          aria-label={searchableSetting("remote-thread-live-updates").title}
        />
      }
    />
  );
}
