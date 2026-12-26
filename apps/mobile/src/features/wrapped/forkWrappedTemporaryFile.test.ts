import { describe, expect, it, vi } from "vite-plus/test";

import { openWrappedTemporaryFile } from "./forkWrappedTemporaryFile";

describe("Wrapped temporary report", () => {
  it("does not display a report written after closing and removes it", async () => {
    let finish!: () => void;
    const write = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const ready = vi.fn();
    const remove = vi.fn(async () => undefined);
    const close = openWrappedTemporaryFile({ write: () => write, remove, ready });
    close();
    finish();
    await write;
    expect(ready).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
  });

  it("removes a partial report on write failure", async () => {
    const write = Promise.reject(new Error("synthetic write failure"));
    const ready = vi.fn();
    const remove = vi.fn(async () => undefined);
    openWrappedTemporaryFile({ write: () => write, remove, ready });
    await write.catch(() => undefined);
    expect(ready).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
  });
});
