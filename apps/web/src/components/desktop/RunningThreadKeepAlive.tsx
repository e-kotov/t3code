import { useAtomMount } from "@effect/atom-react";

import { runningThreadKeepAliveAtom, remoteRunningThreadKeepAliveAtom } from "../../state/threads";
import { useClientSettings } from "../../hooks/useSettings";

export function RunningThreadKeepAlive() {
  useAtomMount(runningThreadKeepAliveAtom);
  const remoteEnabled = useClientSettings((settings) => settings.remoteThreadLiveUpdatesEnabled);
  return remoteEnabled ? <RemoteRunningThreadKeepAlive /> : null;
}

function RemoteRunningThreadKeepAlive() {
  useAtomMount(remoteRunningThreadKeepAliveAtom);
  return null;
}
