import { useAtomValue } from "@effect/atom-react";
import {
  createWrappedHistoryRevisionAtom,
  createWrappedViewAtom,
} from "@t3tools/client-runtime/state/wrapped";

import { environmentPresentations } from "./presentation";
import { environmentShell } from "./shell";
import { serverEnvironment } from "./server";
import { environmentSession } from "./session";

const wrappedViewAtom = createWrappedViewAtom({
  presentationsAtom: environmentPresentations.presentationsAtom,
  sessionStateAtom: environmentSession.sessionStateAtom,
  historyRevisionAtom: createWrappedHistoryRevisionAtom(environmentShell.stateValueAtom),
  server: serverEnvironment,
});

const TIME_ZONE = new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function useWrapped() {
  return useAtomValue(wrappedViewAtom(TIME_ZONE));
}
