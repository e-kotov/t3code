import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";
import { makeThreadShellFixture } from "../../test-fixtures";
import { isSimpleActiveInsertion } from "./thread-list-scroll-anchor";
import { buildThreadListRowItems } from "./threadList";
import { conversationAnchorRows } from "./useConversationScrollAnchor";
import type { ThreadListV2MachineHeaderListItem } from "./conversationListOrder";

it("anchors only ordinary active insertions below retained fork machine headers", () => {
  const environmentId = EnvironmentId.make("office");
  const thread = (id: string) =>
    buildThreadListRowItems({
      items: [
        {
          thread: makeThreadShellFixture({ environmentId, id: ThreadId.make(id), title: id }),
          variant: "card",
          pinned: false,
          snoozed: false,
          wokeAt: null,
          isLast: false,
        },
      ],
      pendingTasks: [],
      settledCount: 0,
      settledShelfExpanded: false,
      settledShelfHeaderIndex: null,
    }).find((item) => item.type === "list-thread")!;
  const header: ThreadListV2MachineHeaderListItem = {
    type: "v2-machine-header",
    key: "v2-machine:0:office",
    environmentId,
    position: 0,
    count: 1,
    label: "Office",
  };
  const existing = thread("old");
  const inserted = thread("new");
  const canAnchor = (
    before: Parameters<typeof conversationAnchorRows>[0],
    after: Parameters<typeof conversationAnchorRows>[0],
  ) => isSimpleActiveInsertion(conversationAnchorRows(before), conversationAnchorRows(after));
  expect(isSimpleActiveInsertion([header, existing], [header, inserted, existing])).toBe(false);
  for (const activeHeader of [header, { ...header, section: "active" as const }]) {
    expect(canAnchor([activeHeader, existing], [activeHeader, inserted, existing])).toBe(true);
    expect(
      canAnchor([activeHeader, existing], [{ ...activeHeader, key: "other" }, inserted, existing]),
    ).toBe(false);
  }
  const parked = { ...header, section: "settled" as const };
  expect(canAnchor([parked, existing], [parked, inserted, existing])).toBe(false);
});
