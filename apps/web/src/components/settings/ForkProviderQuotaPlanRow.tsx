import type {
  ProviderInstanceConfig,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  formatQuotaWeight,
  QUOTA_PLAN_CUSTOM_PRESET,
  quotaPlanPresetsForDriver,
  resolveQuotaPlanOverride,
} from "@t3tools/shared/forkQuotaPlan";
import { useGT } from "gt-react";
import { DraftInput } from "../ui/draft-input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsRow } from "./settingsLayout";

const AUTO_VALUE = "auto";
const MAX_CUSTOM_WEIGHT = 1000;

function parseCustomWeight(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_CUSTOM_WEIGHT) return null;
  return value;
}

export function ForkProviderQuotaPlanRow({
  instanceId,
  instance,
  liveProvider,
  readOnly,
  onUpdate,
}: {
  readonly instanceId: ProviderInstanceId;
  readonly instance: ProviderInstanceConfig;
  readonly liveProvider: ServerProvider | undefined;
  readonly readOnly: boolean;
  readonly onUpdate: (next: ProviderInstanceConfig) => void;
}) {
  const gt = useGT();
  const presets = quotaPlanPresetsForDriver(instance.driver);
  if (presets.length === 0) return null;

  const currentOverride = instance.quotaPlan;
  const resolved = resolveQuotaPlanOverride(instance.driver, currentOverride);
  const selectedValue = !currentOverride
    ? AUTO_VALUE
    : currentOverride.preset === QUOTA_PLAN_CUSTOM_PRESET
      ? QUOTA_PLAN_CUSTOM_PRESET
      : presets.some((preset) => preset.id === currentOverride.preset)
        ? currentOverride.preset
        : AUTO_VALUE;

  const detectedPlan =
    instance.driver === "antigravity" ? undefined : liveProvider?.auth.label?.trim() || undefined;
  const autoLabel = detectedPlan
    ? gt`Auto (${{ plan: detectedPlan }})`
    : gt`Auto (not detected · 1x)`;
  const customLabel = gt({ context: "custom subscription plan weight" })`Custom`;

  const options = [
    { value: AUTO_VALUE, label: autoLabel },
    ...presets.map((preset) => ({
      value: preset.id,
      label: `${preset.label} (${formatQuotaWeight(preset.weight)})`,
    })),
    { value: QUOTA_PLAN_CUSTOM_PRESET, label: customLabel },
  ];
  const selectedLabel =
    options.find((option) => option.value === selectedValue)?.label ?? autoLabel;

  const commitPreset = (next: string | null) => {
    if (typeof next !== "string") return;
    if (next === AUTO_VALUE) {
      const { quotaPlan: _omit, ...rest } = instance;
      onUpdate(rest as ProviderInstanceConfig);
      return;
    }
    if (next === QUOTA_PLAN_CUSTOM_PRESET) {
      const weight =
        currentOverride?.preset === QUOTA_PLAN_CUSTOM_PRESET &&
        typeof currentOverride.weight === "number"
          ? currentOverride.weight
          : (resolved?.weight ?? 1);
      onUpdate({
        ...instance,
        quotaPlan: { preset: QUOTA_PLAN_CUSTOM_PRESET, weight },
      });
      return;
    }
    onUpdate({ ...instance, quotaPlan: { preset: next } });
  };

  const commitWeight = (raw: string) => {
    const parsed = parseCustomWeight(raw);
    if (parsed === null) return;
    onUpdate({
      ...instance,
      quotaPlan: { preset: QUOTA_PLAN_CUSTOM_PRESET, weight: parsed },
    });
  };

  const customWeightValue = String(
    currentOverride?.preset === QUOTA_PLAN_CUSTOM_PRESET &&
      typeof currentOverride.weight === "number"
      ? currentOverride.weight
      : 1,
  );

  return (
    <>
      <SettingsRow
        title={gt`Subscription plan`}
        description={gt`Sets the relative quota size for pooled totals. Leave on Auto to use the detected plan.`}
        control={
          <Select value={selectedValue} disabled={readOnly} onValueChange={commitPreset}>
            <SelectTrigger
              id={`provider-instance-${instanceId}-quota-plan`}
              size="sm"
              className="w-full min-w-44 @min-[32rem]/settings-row:w-56"
              aria-label={gt`Subscription plan`}
            >
              <SelectValue>{selectedLabel}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      {selectedValue === QUOTA_PLAN_CUSTOM_PRESET ? (
        <SettingsRow
          title={gt`Relative weight`}
          description={gt`Multiplier compared to a 1x account for pooled totals.`}
          control={
            <div className="flex items-center justify-end gap-1.5">
              <DraftInput
                id={`provider-instance-${instanceId}-quota-weight`}
                size="sm"
                inputMode="decimal"
                disabled={readOnly}
                className="w-24"
                value={customWeightValue}
                onCommit={commitWeight}
                aria-label={gt`Relative weight`}
                spellCheck={false}
              />
              <span aria-hidden className="text-xs text-muted-foreground">
                ×
              </span>
            </div>
          }
        />
      ) : null}
    </>
  );
}
