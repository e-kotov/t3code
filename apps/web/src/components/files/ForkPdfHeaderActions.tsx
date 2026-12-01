import { useAtomValue } from "@effect/atom-react";
import { AuthOrchestrationOperateScope, type EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { GaugeIcon, SquareArrowOutUpRightIcon } from "lucide-react";
import { isElectron } from "~/env";
import { clientHostEnvironmentAtom } from "~/state/clientHostEnvironment";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { shellEnvironment } from "~/state/shell";
import { useAtomCommand } from "~/state/use-atom-command";
import { FileSurfaceAction } from "./fileSurfaceChrome";
import {
  canOpenInPreviewApp,
  previewAppLaunchInput,
  useDesktopNativePdfViewer,
} from "./forkPdfViewerPreference";

// An app name, which stays in English.
const PREVIEW_APP_NAME = "Preview";

/**
 * File panel header actions for a PDF: the desktop switch between the in-app viewer and
 * Chromium's, and Open in Preview when the desktop app's own server is on this Mac.
 */
export function ForkPdfHeaderActions(props: {
  readonly environmentId: EnvironmentId;
  readonly absolutePath: string;
}) {
  const gt = useGT();
  const [nativeViewer, setNativeViewer] = useDesktopNativePdfViewer();
  const isClientHost = useAtomValue(clientHostEnvironmentAtom(props.environmentId));
  const config = useAtomValue(serverEnvironment.configValueAtom(props.environmentId));
  const canOperateHost = useEnvironmentScope(props.environmentId, AuthOrchestrationOperateScope);
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor);
  const canOpenInPreview = canOpenInPreviewApp({
    isDesktopShell: isElectron,
    isClientHost,
    canOperateHost,
    hostOs: config?.environment.platform.os,
  });
  return (
    <>
      {isElectron ? (
        <FileSurfaceAction
          label={gt("Fast PDF viewer")}
          pressed={nativeViewer}
          onPress={() => setNativeViewer(!nativeViewer)}
        >
          <GaugeIcon className="size-3.5" />
        </FileSurfaceAction>
      ) : null}
      {canOpenInPreview ? (
        <FileSurfaceAction
          label={gt("Open in {editor}", { editor: PREVIEW_APP_NAME })}
          onPress={() => {
            void openInEditor({
              environmentId: props.environmentId,
              input: previewAppLaunchInput(props.absolutePath),
            });
          }}
        >
          <SquareArrowOutUpRightIcon className="size-3.5" />
        </FileSurfaceAction>
      ) : null}
    </>
  );
}
