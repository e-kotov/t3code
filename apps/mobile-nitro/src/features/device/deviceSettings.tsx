import { msg, type Msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { type StackNavigationProp } from "nitro-ui-navigation";

import type { MessageResolver } from "../../i18n/messages.ts";
import type { SettingsRoutes } from "../../routes.ts";
import { openTabDetail } from "../../navigation/rootNavigation.ts";
import { selectSplitDetail, type SplitRole } from "../../navigation/splitView.ts";
import type { CommandPaletteItem } from "../keyboard/commandPaletteItems.ts";
import { builtInTailnetController, useBuiltInTailnet } from "./builtInTailnet.ts";
import { builtInTailnetRowDetail } from "./builtInTailnetPresentation.ts";

type DeviceSettingsRoutes = Pick<SettingsRoutes, "BuiltInTailscale" | "DeviceUtilities">;

const ROW_IDS: Readonly<Record<keyof DeviceSettingsRoutes, string>> = {
  BuiltInTailscale: "built-in-tailscale",
  DeviceUtilities: "device-utilities",
};

const openDevicePage =
  (screen: keyof DeviceSettingsRoutes) => (navigation: object, role: SplitRole | null) =>
    selectSplitDetail<DeviceSettingsRoutes, keyof DeviceSettingsRoutes>(
      navigation as Pick<StackNavigationProp<DeviceSettingsRoutes>, "dispatch" | "push">,
      role,
      screen,
    );

/** Re-renders the Settings list when the built-in Tailscale row's value changes. */
export const useDeviceSettingsRowsLive = useBuiltInTailnet;

/** Rows for the Settings list's Connections group, as apps/mobile adds them on Android. */
export function deviceSettingsRows(m: MessageResolver): ReadonlyArray<{
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly terms: ReadonlyArray<string | Msg>;
  readonly detail?: string;
  readonly open: (navigation: object, role: SplitRole | null) => void;
}> {
  if (Platform.OS !== "android") return [];
  return [
    ...(builtInTailnetController.isAvailable()
      ? [
          {
            id: ROW_IDS.BuiltInTailscale,
            icon: "point.3.connected.trianglepath.dotted",
            title: m(msg("Built-in Tailscale")),
            detail: builtInTailnetRowDetail(builtInTailnetController.getSnapshot(), m),
            terms: [
              "tailscale",
              "tailnet",
              "vpn",
              msg({ context: "settings search keyword" })`phone sharing`,
              msg({ context: "settings search keyword" })`remote access`,
            ],
            open: openDevicePage("BuiltInTailscale"),
          },
        ]
      : []),
    {
      id: ROW_IDS.DeviceUtilities,
      icon: "wrench.and.screwdriver",
      title: m(msg("Utilities")),
      terms: [
        "termux",
        msg({ context: "settings search keyword" })`commands`,
        msg({ context: "settings search keyword" })`services`,
        msg({ context: "settings search keyword" })`health checks`,
      ],
      open: openDevicePage("DeviceUtilities"),
    },
  ];
}

/** The Settings row to highlight for a device page shown in the split detail column. */
export function deviceSettingsRowId(routeName: string): string | null {
  return Object.hasOwn(ROW_IDS, routeName)
    ? ROW_IDS[routeName as keyof DeviceSettingsRoutes]
    : null;
}

/** Command palette actions that open the device pages on Android. */
export function deviceCommandPaletteActions(m: MessageResolver): CommandPaletteItem[] {
  if (Platform.OS !== "android") return [];
  return [
    ...(builtInTailnetController.isAvailable()
      ? [
          {
            key: "builtInTailscale",
            kind: "action" as const,
            title: m(msg("Built-in Tailscale")),
            searchTerms: ["tailscale", "tailnet", "vpn", "phone sharing", "remote access"],
            run: () => openTabDetail("SettingsTab", "BuiltInTailscale"),
          },
        ]
      : []),
    {
      key: "deviceUtilities",
      kind: "action",
      title: m(msg("Utilities")),
      searchTerms: ["termux", "commands", "services", "health checks"],
      run: () => openTabDetail("SettingsTab", "DeviceUtilities"),
    },
  ];
}
