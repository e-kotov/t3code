import { msg } from "gt-i18n";

import { useMessages } from "../../i18n/messages.ts";
import { confirmAlert } from "../../ui/uikit.ts";
import { ActionRow } from "../settings/controls.tsx";

export function DeviceConfirmRow(props: {
  readonly icon: string;
  readonly title: string;
  readonly confirmTitle: string;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
  readonly onConfirm: () => void;
}) {
  const m = useMessages();
  return (
    <ActionRow
      icon={props.icon}
      title={props.title}
      disabled={props.disabled === true}
      onPress={async () => {
        if (
          await confirmAlert({
            title: props.title,
            message: props.confirmTitle,
            confirmTitle: m(msg("Confirm")),
            destructive: props.destructive === true,
          })
        ) {
          props.onConfirm();
        }
      }}
    />
  );
}
