import { describe, expect, it } from "vite-plus/test";
import { refreshPdfRenderPriority, takePdfRenderTurn } from "./forkPdfRenderQueue";

// The queue hands out turns in microtasks, so draining a few settles every pending start.
const settled = async () => {
  for (let tick = 0; tick < 10; tick++) await Promise.resolve();
};

function track(document: object, distances: Map<string, number>, names: readonly string[]) {
  const started: string[] = [];
  const turns = new Map(
    names.map((name) => {
      const turn = takePdfRenderTurn(document, () => distances.get(name) ?? Infinity);
      void turn.ready.then(() => started.push(name));
      return [name, turn] as const;
    }),
  );
  return { started, turns };
}

describe("takePdfRenderTurn", () => {
  it("starts the page nearest the view first, even when a farther page asked first", async () => {
    const distances = new Map([
      ["above", 800],
      ["visible", 0],
      ["below", 400],
    ]);
    const { started } = track({}, distances, ["above", "visible", "below"]);
    await settled();
    expect(started).toEqual(["visible"]);
  });

  it("runs one page at a time and hands the turn to the nearest waiting page", async () => {
    const distances = new Map([
      ["a", 0],
      ["b", 900],
      ["c", 300],
    ]);
    const { started, turns } = track({}, distances, ["a", "b", "c"]);
    await settled();
    expect(started).toEqual(["a"]);
    turns.get("a")!.release();
    await settled();
    expect(started).toEqual(["a", "c"]);
    turns.get("c")!.release();
    await settled();
    expect(started).toEqual(["a", "c", "b"]);
  });

  it("starts every page in view together and holds pages outside it until they finish", async () => {
    const distances = new Map([
      ["first", 0],
      ["second", 0],
      ["below", 600],
    ]);
    const { started, turns } = track({}, distances, ["below", "first", "second"]);
    await settled();
    expect(started).toEqual(["first", "second"]);
    turns.get("first")!.release();
    await settled();
    expect(started).toEqual(["first", "second"]);
    turns.get("second")!.release();
    await settled();
    expect(started).toEqual(["first", "second", "below"]);
  });

  it("starts a page whose distance is unknown once nothing else is running", async () => {
    const { started } = track({}, new Map(), ["detached"]);
    await settled();
    expect(started).toEqual(["detached"]);
  });

  it("re-reads distances when a turn frees, so a page scrolled into view moves ahead", async () => {
    const distances = new Map([
      ["first", 0],
      ["near", 100],
      ["far", 2000],
    ]);
    const { started, turns } = track({}, distances, ["first", "near", "far"]);
    await settled();
    distances.set("far", 0);
    distances.set("near", 1500);
    turns.get("first")!.release();
    await settled();
    expect(started).toEqual(["first", "far"]);
  });

  it("coalesces rescans and starts pages scrolled into view before a running turn releases", async () => {
    const document = {};
    let distance = 100;
    let reads = 0;
    const first = takePdfRenderTurn(document, () => 0);
    const second = takePdfRenderTurn(document, () => {
      reads++;
      return distance;
    });
    let started = false;
    void second.ready.then(() => (started = true));
    await first.ready;
    expect(started).toBe(false);
    expect(reads).toBe(1);

    distance = 0;
    refreshPdfRenderPriority(document);
    refreshPdfRenderPriority(document);
    await settled();
    expect(started).toBe(true);
    expect(reads).toBe(2);

    first.release();
    second.release();
  });

  it("drops a withdrawn page and keeps the queue moving when the running page unmounts", async () => {
    const distances = new Map([
      ["running", 0],
      ["withdrawn", 10],
      ["next", 20],
    ]);
    const { started, turns } = track({}, distances, ["running", "withdrawn", "next"]);
    await settled();
    turns.get("withdrawn")!.release();
    turns.get("running")!.release();
    turns.get("running")!.release();
    await settled();
    expect(started).toEqual(["running", "next"]);
  });

  it("queues each document separately", async () => {
    const distances = new Map([
      ["one", 0],
      ["one-below", 500],
      ["two-below", 500],
    ]);
    // Document one's page in view holds its turn, so its off-screen page waits;
    // document two's off-screen page has no page ahead of it in its own queue.
    const first = track({}, distances, ["one", "one-below"]);
    const second = track({}, distances, ["two-below"]);
    await settled();
    expect(first.started).toEqual(["one"]);
    expect(second.started).toEqual(["two-below"]);
  });
});
