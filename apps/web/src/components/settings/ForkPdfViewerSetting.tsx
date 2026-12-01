import { useGT } from "gt-react";
import { isElectron } from "../../env";
import {
  pdfOpenFailureMessage,
  pdfOpenWithBridge,
  resolvePdfApp,
  usePdfAppPreference,
  usePdfReaderApps,
} from "../files/forkPdfOpenWith";
import { useDesktopNativePdfViewer } from "../files/forkPdfViewerPreference";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { toastManager } from "../ui/toast";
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
        <ForkPdfAppSetting />
        <ForkPdfCopiesSetting />
      </SettingsUnavailableGroup>
    </SettingsSection>
  );
}

// Select values must be strings; the system default is stored as null.
const SYSTEM_DEFAULT = "";

/** The Mac app a PDF header's Open button uses; only the Mac desktop app can list them. */
function ForkPdfAppSetting() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const bridge = pdfOpenWithBridge();
  const apps = usePdfReaderApps(bridge);
  const [preferred, setPreferred] = usePdfAppPreference();
  if (bridge === null || apps === null || apps.apps.length === 0) return null;
  const systemDefault = resolvePdfApp(apps, null).app;
  const value = resolvePdfApp(apps, preferred).launchPath ?? SYSTEM_DEFAULT;
  const defaultLabel = systemDefault
    ? gt("System default ({app})", { app: systemDefault.name })
    : gt("System default");
  const labelOf = (path: string) =>
    path === SYSTEM_DEFAULT
      ? defaultLabel
      : (apps.apps.find((app) => app.path === path)?.name ?? defaultLabel);
  return (
    <SettingsRow
      {...searchableSetting("default-pdf-app")}
      devicePreference
      description={gt(
        "The app the Open button in a PDF's header uses. A PDF from another machine opens as a copy.",
      )}
      resetAction={
        value !== SYSTEM_DEFAULT ? (
          <SettingResetButton
            ariaLabel={gt("Reset PDF app to default")}
            onClick={() => setPreferred(null)}
          />
        ) : null
      }
      control={
        <Select
          value={value}
          onValueChange={(next) =>
            setPreferred(typeof next === "string" && next !== SYSTEM_DEFAULT ? next : null)
          }
        >
          <SelectTrigger size="sm" aria-label={gt("PDF app")}>
            <SelectValue>
              {(current: string | null) => labelOf(current ?? SYSTEM_DEFAULT)}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            <SelectItem value={SYSTEM_DEFAULT}>{defaultLabel}</SelectItem>
            {apps.apps.map((app) => (
              <SelectItem key={app.path} value={app.path}>
                {app.name}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}

/** Copies of PDFs from other machines; ones the reader changed stay until they delete them. */
function ForkPdfCopiesSetting() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const bridge = pdfOpenWithBridge();
  if (bridge === null) return null;
  return (
    <SettingsRow
      {...searchableSetting("pdf-copies")}
      devicePreference
      description={gt(
        "PDFs from other machines open as copies on this Mac. Copies you add notes to stay until you delete them; unchanged ones go after a week unused.",
      )}
      control={
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void bridge.showCopies().catch((cause: unknown) =>
              toastManager.add({
                type: "error",
                title: gt("Could not show the PDF copies"),
                description: pdfOpenFailureMessage(cause) ?? gt("Please try again."),
              }),
            );
          }}
        >
          {gt("Show in Finder")}
        </Button>
      }
    />
  );
}
