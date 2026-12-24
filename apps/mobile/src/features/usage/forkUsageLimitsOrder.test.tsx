import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const fixtures = vi.hoisted(() => {
  // The server sorts by kind, then id, so agy's Claude and GPT bucket ("3p-") arrives before Gemini.
  const windows = [
    { id: "3p-5h", kind: "session", label: "Claude and GPT models · 5-hour", usedPercent: 0 },
    { id: "gemini-5h", kind: "session", label: "Gemini Models · 5-hour", usedPercent: 40 },
    { id: "3p-weekly", kind: "weekly", label: "Claude and GPT models · Weekly", usedPercent: 10 },
    { id: "gemini-weekly", kind: "weekly", label: "Gemini Models · Weekly", usedPercent: 60 },
  ] as const;
  return {
    windows,
    showUsed: false,
    usageLimitsShowUsedAtom: Symbol("usageLimitsShowUsed"),
    presentations: new Map([["environment", {}]]),
    quotaSources: [
      {
        key: "environment:saia",
        label: "SAIA",
        quotaAccounts: [
          {
            id: "saia-account",
            label: "SAIA account",
            windows: [{ id: "day", kind: "other", label: "Daily requests", usedPercent: 25 }],
          },
        ],
      },
    ],
  };
});

vi.mock("react-native", () => ({
  View: (props: { readonly children?: ReactNode }) => <div>{props.children}</div>,
  Pressable: (props: { readonly children?: ReactNode }) => <div>{props.children}</div>,
}));
// This DOM test covers quota text and order, not the native bar drawing.
vi.mock("react-native-svg", () => ({
  Svg: (props: { readonly children?: ReactNode }) => <svg>{props.children}</svg>,
  Defs: () => null,
  Path: () => null,
  Pattern: () => null,
  Rect: () => null,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@react-navigation/native", () => ({ useNavigation: () => ({ navigate: vi.fn() }) }));
vi.mock("../../state/preferences", () => ({
  usageLimitsShowUsedAtom: fixtures.usageLimitsShowUsedAtom,
}));
vi.mock("@effect/atom-react", () => ({
  useAtomValue: (atom: unknown) =>
    atom === fixtures.usageLimitsShowUsedAtom ? fixtures.showUsed : fixtures.presentations,
}));
vi.mock("@t3tools/client-runtime/provider-clients", () => ({ providerClients: new Map() }));
vi.mock("@t3tools/client-runtime/state/provider-instance-display", () => ({
  normalizeProviderAccentColor: () => undefined,
}));
vi.mock("@t3tools/shared/usageLimits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@t3tools/shared/usageLimits")>()),
  collectLimitAccounts: () =>
    ["first", "second"].map((key) => ({
      key,
      driver: ProviderDriverKind.make("antigravity"),
      displayName: null,
      email: undefined,
      plan: undefined,
      accentColor: undefined,
      environments: [],
      sourceLabel: null,
      redeem: null,
      limits: { checkedAt: "2026-12-04T11:59:00Z", windows: fixtures.windows },
    })),
  collectHttpQuotaSources: () => fixtures.quotaSources,
}));
vi.mock("@t3tools/shared/usageLimitsCopy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@t3tools/shared/usageLimitsCopy")>()),
  collectExternalUsageLinks: () => [],
  collectLimitNotices: () => [],
}));
vi.mock("../../lib/clock", () => ({ useNowMinuteMs: () => 0 }));
vi.mock("../../lib/openExternalUrl", () => ({ tryOpenExternalUrl: vi.fn() }));
vi.mock("../../components/ui/ScreenScrollView", () => ({ ScreenScrollView: () => null }));
vi.mock("../../components/ui/AppSymbol", () => ({ SymbolView: () => null }));
vi.mock("../../components/ui/AppText", () => ({
  AppText: (props: { readonly children?: ReactNode }) => <span>{props.children}</span>,
}));
vi.mock("../../components/ProviderIcon", () => ({ ProviderIcon: () => null }));
vi.mock("../settings/components/SettingsScreen", () => ({ SettingsScreen: () => null }));
vi.mock("../../state/presentation", () => ({
  environmentPresentations: { presentationsWithProvidersAtom: {} },
}));
vi.mock("../../native/v5-workspace-context", async () => {
  const { createContext } = await import("react");
  return { NativeWorkspaceTabActivityContext: createContext(null) };
});
vi.mock("../home/home-route-visibility", () => ({
  useAtomValueWhileVisible: () => fixtures.presentations,
}));
vi.mock("./UsageLimitsSection", () => ({
  refillLabel: () => null,
  ResetCredits: () => null,
  resetLabels: () => null,
}));
vi.mock("./usageProviders", () => ({
  usageProviderKind: () => "antigravity",
  useProviderColors: () => ({ antigravity: "#8c7bd1", codex: "#000000" }),
}));

import { UsageLimitsSection } from "./UsageLimitsPooled";

it.each([false, true])("keeps agent and quota card order with used mode %s", (showUsed) => {
  fixtures.showUsed = showUsed;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() =>
      root.render(
        <UsageLimitsSection
          now={Date.parse("2026-12-04T12:00:00Z")}
          failedLabels={[]}
          selectedEnvironmentIds={null}
        />,
      ),
    );
    const text = container.textContent ?? "";
    const positions = [
      "Gemini Models · 5-hour",
      "Gemini Models · Weekly",
      "Claude and GPT models · 5-hour",
      "Claude and GPT models · Weekly",
      "SAIA",
    ].map((label) => [label, text.indexOf(label)] as const);

    expect(text).toContain(showUsed ? "25% used" : "75% left");
    expect(positions.every(([, index]) => index >= 0)).toBe(true);
    expect(positions.map(([label]) => label)).toEqual(
      positions.toSorted((left, right) => left[1] - right[1]).map(([label]) => label),
    );
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
