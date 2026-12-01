import { useGT } from "gt-react";
import { isElectron } from "../../env";
import { useDesktopNativePdfViewer } from "../files/forkPdfViewerPreference";
import { Switch } from "../ui/switch";
import {
  SettingResetButton,
  SettingsRow,
  SettingsSection,
  SettingsUnavailableGroup,
} from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

/**
 * The default for the gauge button in a PDF's header. Both write the same device preference, so
 * a switch in either place shows in the other.
 */
export function ForkPdfViewerSetting() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const [nativeViewer, setNativeViewer] = useDesktopNativePdfViewer();
  const disabled = !isElectron;
  const unavailable = isElectron
    ? undefined
    : gt("Only for the desktop app. Browsers show PDFs in their own viewer if they have one.");
  return (
    <SettingsSection id="pdf-files" title={gt("PDF files")}>
      <SettingsUnavailableGroup message={unavailable}>
        <SettingsRow
          {...searchableSetting("fast-pdf-viewer")}
          devicePreference
          description={gt(
            "Open PDFs in Chromium's built-in viewer, which draws pages much faster. The in-app viewer keeps its Find box, your place when an agent rewrites the file, and links that open in the browser panel. The gauge button in a PDF's header switches this too.",
          )}
          resetAction={
            !disabled && nativeViewer ? (
              <SettingResetButton
                ariaLabel={gt("Reset fast PDF viewer to default")}
                onClick={() => setNativeViewer(false)}
              />
            ) : null
          }
          control={
            <Switch
              disabled={disabled}
              checked={nativeViewer}
              onCheckedChange={(checked) => setNativeViewer(Boolean(checked))}
              aria-label={gt("Fast PDF viewer")}
            />
          }
        />
      </SettingsUnavailableGroup>
    </SettingsSection>
  );
}
