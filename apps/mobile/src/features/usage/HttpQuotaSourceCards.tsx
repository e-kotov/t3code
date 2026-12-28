import {
  collectHttpQuotaSources,
  remainingPercent,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { blockingHttpQuotaWindow } from "@t3tools/shared/forkQuotaAvailability";
import { useGT, useMessages } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { resetLabels } from "./UsageLimitsSection";

/** Quota services such as SAIA, listed after the agent providers on the Usage screen. */
export function HttpQuotaSourceCards({
  sources,
  now,
  showUsed,
}: {
  readonly sources: ReturnType<typeof collectHttpQuotaSources>;
  readonly now: number;
  readonly showUsed: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <>
      {sources.map((source) => (
        <View key={source.key} className="gap-3 rounded-[24px] bg-grouped-card p-4">
          <Text className="text-base font-t3-medium text-foreground">{source.label}</Text>
          {source.quotaAccounts?.map((account) => (
            <View key={account.id} className="gap-1">
              <Text className="text-sm font-t3-medium text-foreground">{account.label}</Text>
              {account.windows.map((window) => {
                const remaining = remainingPercent(window);
                const blockedBy = blockingHttpQuotaWindow(source, account, window, now);
                const reset = resetLabels(window, now, m);
                return (
                  <View key={window.id} className="flex-row justify-between gap-3">
                    <Text className="shrink text-sm text-foreground-muted">{window.label}</Text>
                    <Text className="text-sm text-foreground-muted">
                      {showUsed
                        ? gt`${{ used: usageLimitDisplayPercent(remaining, true) }}% used`
                        : gt`${{ remaining }}% left`}
                      {blockedBy ? ` · ${gt`Unavailable`}` : ""}
                      {reset ? ` · ${reset.compact}` : ""}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </>
  );
}
