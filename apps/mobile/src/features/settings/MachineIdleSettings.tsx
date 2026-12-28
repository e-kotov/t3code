import {
  atomCommandFailureMessage,
  isAtomCommandInterrupted,
} from "@t3tools/client-runtime/state/runtime";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import { useGT } from "gt-react-native";
import * as Dialog from "../../components/ui/Dialog";
import { useEnvironments } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { IdleThreadSettings, type IdleThreadMachineTarget } from "./IdleThreadSettings";
import { SettingsSection } from "./components/SettingsSection";
import { type SettingsTarget, useSettingsEnvironmentFilter } from "./settings-environment-filter";

const idleMachine = (target: SettingsTarget): IdleThreadMachineTarget => ({
  environmentId: target.environmentId,
  label: target.label,
  settings: target.serverConfig.settings,
  capabilities: target.serverConfig.environment.capabilities,
});

function MachineIdleSettings({ environment }: { readonly environment: SettingsTarget }) {
  const gt = useGT();
  const canWrite = useEnvironmentScope(environment.environmentId, AuthSettingsWriteScope);
  const { environments } = useEnvironments();
  const update = useAtomCommand(serverEnvironment.updateSettings, {
    label: "idle thread settings",
  });
  const others = environments.filter(
    (entry): entry is SettingsTarget =>
      entry.environmentId !== environment.environmentId &&
      entry.connection.phase === "connected" &&
      entry.serverConfig !== null,
  );
  return (
    <IdleThreadSettings
      machine={idleMachine(environment)}
      others={others.map(idleMachine)}
      canWrite={canWrite}
      onSave={async (environmentId, patch) => {
        const result = await update({ environmentId, input: { patch } });
        if (result._tag === "Success") return true;
        if (environmentId === environment.environmentId && !isAtomCommandInterrupted(result))
          Dialog.alert(gt`Could not save settings`, atomCommandFailureMessage(result));
        return false;
      }}
    />
  );
}

/** One idle section per environment Settings shows; mounted below the Providers list. */
export function MachineIdleSections() {
  const { selectedTargets } = useSettingsEnvironmentFilter();
  return selectedTargets.map((environment) => (
    <SettingsSection key={environment.environmentId} title={environment.label}>
      <MachineIdleSettings environment={environment} />
    </SettingsSection>
  ));
}
