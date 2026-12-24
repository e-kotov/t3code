import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { GaugeIcon } from "lucide-react";
import { isElectron } from "~/env";
import { FileSurfaceAction } from "./fileSurfaceChrome";
import { ForkPdfOpenWith } from "./ForkPdfOpenWith";
import { useDesktopNativePdfViewer } from "./forkPdfViewerPreference";

/**
 * File panel header actions for a PDF: the desktop switch between the in-app viewer and
 * Chromium's, and on a Mac, Open in the PDF app of the reader's choice.
 */
export function ForkPdfHeaderActions(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly absolutePath: string;
}) {
  const gt = useGT();
  const [nativeViewer, setNativeViewer] = useDesktopNativePdfViewer();
  return (
    <>
      {isElectron ? (
        <FileSurfaceAction
          label={gt`Fast PDF viewer`}
          pressed={nativeViewer}
          onPress={() => setNativeViewer(!nativeViewer)}
        >
          <GaugeIcon className="size-3.5" />
        </FileSurfaceAction>
      ) : null}
      <ForkPdfOpenWith
        environmentId={props.environmentId}
        cwd={props.cwd}
        absolutePath={props.absolutePath}
      />
    </>
  );
}
