import { describe, expect, it } from "vite-plus/test";

import { loopbackUrlForDevice } from "./browserTabs";

describe("loopbackUrlForDevice (fork browser proxy)", () => {
  it("keeps explicitly proxied tabs on the server browser", () => {
    expect(loopbackUrlForDevice("http://localhost:3000/", "http://proxy.test:8080")).toBeNull();
    expect(loopbackUrlForDevice("http://localhost:3000/", "")).toBe("http://localhost:3000/");
  });
});
