import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";

vi.mock(import("~/env"), async (original) => ({
  ...(await original()),
  isElectron: false,
}));

import {
  __resetClientSettingsPersistenceForTests,
  __setClientSettingsForTests,
} from "~/hooks/useSettings";
import { ForkRemoteThreadLiveUpdatesRow } from "./ForkRemoteThreadLiveUpdatesRow";

it("does not display the desktop preference on web, even if a stored value is true", async () => {
  __resetClientSettingsPersistenceForTests();
  using _settings = {
    [Symbol.dispose]: () => __resetClientSettingsPersistenceForTests(),
  };
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    remoteThreadLiveUpdatesEnabled: true,
  });
  await using screen = await render(<ForkRemoteThreadLiveUpdatesRow />);
  await expect
    .element(screen.getByRole("switch", { name: "Live updates from remote threads" }))
    .not.toBeInTheDocument();
});
