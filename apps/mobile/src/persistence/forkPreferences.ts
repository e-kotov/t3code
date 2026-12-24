/** Preferences only the fork has, kept apart so upstream can edit its own list freely. */
export interface ForkPreferences {
  readonly conversationMachineOrder?: readonly string[];
  readonly workingSidebarFirst?: boolean;
}

export function sanitizeForkPreferences(parsed: ForkPreferences): ForkPreferences {
  return {
    ...(typeof parsed.workingSidebarFirst === "boolean"
      ? { workingSidebarFirst: parsed.workingSidebarFirst }
      : {}),
    ...(Array.isArray(parsed.conversationMachineOrder)
      ? {
          conversationMachineOrder: parsed.conversationMachineOrder.filter(
            (id): id is string => typeof id === "string",
          ),
        }
      : {}),
  };
}
