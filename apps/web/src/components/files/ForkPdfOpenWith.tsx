import { useAtomValue } from "@effect/atom-react";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { AuthFilesystemReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  PDF_OPEN_WITH_MAX_BYTES,
  type PdfReaderApp,
} from "@t3tools/contracts/fork/forkPdfOpenWith";
import { useGT } from "gt-react";
import { ChevronDownIcon, SquareArrowOutUpRightIcon } from "lucide-react";
import { useState } from "react";

import { resolveAssetUrl } from "~/assets/assetUrls";
import { clientHostEnvironmentAtom } from "~/state/clientHostEnvironment";
import { assetEnvironment } from "~/state/assets";
import { readPreparedConnection, useEnvironmentScope } from "~/state/session";
import { useAtomQueryRunner } from "~/state/use-atom-query-runner";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuItemDetail, MenuItemLabel, MenuPopup, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";
import {
  pdfOpenFailureMessage,
  pdfOpenWithBridge,
  readLimitedBytes,
  resolvePdfApp,
  usePdfAppPreference,
  usePdfReaderApps,
} from "./forkPdfOpenWith";

function AppIcon(props: { readonly app: PdfReaderApp | null }) {
  return props.app?.icon ? (
    <img src={props.app.icon} alt="" aria-hidden="true" className="size-4 shrink-0" />
  ) : (
    <SquareArrowOutUpRightIcon aria-hidden="true" className="size-3.5 shrink-0" />
  );
}

/**
 * Open in a Mac app, chosen from the apps macOS lists for PDFs. A PDF on this Mac opens in place;
 * one from another machine is fetched and opened as a local copy.
 */
export function ForkPdfOpenWith(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly absolutePath: string;
}) {
  const gt = useGT();
  const bridge = pdfOpenWithBridge();
  const apps = usePdfReaderApps(bridge);
  const [preferred, setPreferred] = usePdfAppPreference();
  const [opening, setOpening] = useState(false);
  const isClientHost = useAtomValue(clientHostEnvironmentAtom(props.environmentId));
  const canReadFiles = useEnvironmentScope(props.environmentId, AuthFilesystemReadScope);
  const createUrl = useAtomQueryRunner(assetEnvironment.createUrl, {
    reportFailure: false,
    refresh: true,
  });
  if (bridge === null || !canReadFiles) return null;

  const { app: current, launchPath } = resolvePdfApp(apps, preferred);

  const readCopy = async () => {
    const httpBaseUrl = readPreparedConnection(props.environmentId)?.httpBaseUrl;
    if (!httpBaseUrl) throw new Error(gt`Reconnect to the environment and try again.`);
    const result = await createUrl({
      environmentId: props.environmentId,
      input: {
        resource: {
          _tag: "draft-workspace-file",
          cwd: props.cwd,
          path: props.absolutePath,
          disposition: "attachment",
        },
      },
    });
    if (result._tag === "Failure") throw squashAtomCommandFailure(result);
    const url = resolveAssetUrl(httpBaseUrl, result.value.relativeUrl);
    if (!url) throw new Error(gt`The file could not be loaded. Try again.`);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(gt`The file could not be fetched (HTTP ${{ status: response.status }}).`);
    }
    const bytes = await readLimitedBytes(response, PDF_OPEN_WITH_MAX_BYTES);
    if (bytes === null) throw new Error(gt`The PDF is too large to copy to this Mac.`);
    return bytes;
  };

  const open = (appPath: string | null) => {
    if (opening) return;
    setOpening(true);
    void (async () => {
      if (isClientHost) {
        await bridge.open({
          _tag: "local",
          environmentId: props.environmentId,
          path: props.absolutePath,
          appPath,
        });
      } else {
        const bytes = await readCopy();
        await bridge.open({
          _tag: "copy",
          environmentId: props.environmentId,
          path: props.absolutePath,
          bytes,
          appPath,
        });
      }
    })()
      .catch((cause: unknown) =>
        toastManager.add({
          type: "error",
          title: gt`Could not open the PDF`,
          description: pdfOpenFailureMessage(cause) ?? gt`Please try again.`,
        }),
      )
      .finally(() => setOpening(false));
  };

  // A copy of a remote PDF keeps the reader's notes, not the file on the server.
  const primaryLabel = isClientHost
    ? current
      ? gt`Open in ${{ app: current.name }}`
      : gt`Open in the default app`
    : current
      ? gt`Open a copy in ${{ app: current.name }}`
      : gt`Open a copy in the default app`;
  const choices = apps?.apps ?? [];
  const systemDefault = resolvePdfApp(apps, null).app;

  return (
    <span className="flex shrink-0 items-center" role="group" aria-label={gt`Open in a PDF app`}>
      <SharedTooltipTrigger
        label={primaryLabel}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={primaryLabel}
            disabled={opening}
            onClick={() => open(launchPath)}
          >
            <AppIcon app={current} />
          </Button>
        }
      />
      {choices.length > 0 ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="-ms-1 shrink-0"
                aria-label={gt`Choose PDF app`}
                disabled={opening}
              />
            }
          >
            <ChevronDownIcon aria-hidden="true" className="size-3.5" />
          </MenuTrigger>
          <MenuPopup align="end" className="max-h-96 overflow-y-auto">
            <MenuItem
              onClick={() => {
                setPreferred(null);
                open(null);
              }}
            >
              <AppIcon app={systemDefault} />
              <MenuItemLabel>{gt`System default`}</MenuItemLabel>
              {systemDefault ? <MenuItemDetail>{systemDefault.name}</MenuItemDetail> : null}
            </MenuItem>
            {choices.map((app) => (
              <MenuItem
                key={app.path}
                onClick={() => {
                  setPreferred(app.path);
                  open(app.path);
                }}
              >
                <AppIcon app={app} />
                <MenuItemLabel>{app.name}</MenuItemLabel>
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      ) : null}
    </span>
  );
}
