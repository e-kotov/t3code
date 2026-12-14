import type { ComponentProps } from "react";
import { View } from "react-native";
import { ThreadListRow, ThreadListWorkingShelfHeader } from "./thread-list-items";

function Divider({ pane }: { readonly pane?: "screen" | "sidebar" }) {
  return (
    <View
      className={
        pane === "sidebar" ? "mx-3 mt-3 h-px bg-drawer-border" : "mx-5 mt-3 h-px bg-border"
      }
    />
  );
}

export function WorkingSidebarRow({
  workingDivider,
  ...props
}: ComponentProps<typeof ThreadListRow> & { readonly workingDivider: boolean }) {
  if (!workingDivider) return <ThreadListRow {...props} />;
  return (
    <View>
      <Divider pane={props.pane} />
      <ThreadListRow {...props} />
    </View>
  );
}

export function WorkingSidebarHeader(props: ComponentProps<typeof ThreadListWorkingShelfHeader>) {
  return (
    <View>
      <Divider pane={props.pane} />
      <ThreadListWorkingShelfHeader {...props} />
    </View>
  );
}
