import { RegistryContext } from "@effect/atom-react";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProjectSearchEntriesResult } from "@t3tools/contracts/project";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

const searches = vi.hoisted(() => ({
  atoms: new Map<string, unknown>(),
  requested: [] as string[],
}));

const primaryEnvironmentId = EnvironmentId.make("primary");
const activeThreadRef = {
  environmentId: primaryEnvironmentId,
  threadId: ThreadId.make("thread-1"),
} as const;

vi.mock(import("../../hooks/useActiveProjectTarget"), () => ({
  useActiveProjectTarget: () => ({
    environmentId: primaryEnvironmentId,
    cwd: "/repo",
    projectName: "demo-app",
    threadRef: activeThreadRef,
  }),
}));
vi.mock(import("../../state/filesystem"), async (original) => ({
  ...(await original()),
  useFilesystemReadAccess: () => ({ canReadFiles: true, isPending: false, error: null }),
}));
vi.mock(import("../../state/projects"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    projectEnvironment: {
      ...actual.projectEnvironment,
      searchEntries: ((target: { input: { query: string } }) => {
        searches.requested.push(target.input.query);
        return searches.atoms.get(target.input.query);
      }) as unknown as typeof actual.projectEnvironment.searchEntries,
    },
  };
});

import { render } from "../../../test/render";
import { useDebouncedValue, useProjectPathSearch } from "../../state/queries";
import { useRightPanelStore } from "../../rightPanelStore";
import { ProjectFilePicker } from "./ProjectFilePicker";

function searchAtom(query: string) {
  const atom = Atom.make<AsyncResult.AsyncResult<ProjectSearchEntriesResult, Error>>(
    AsyncResult.initial(true),
  ).pipe(Atom.keepAlive);
  searches.atoms.set(query, atom);
  return atom;
}

function fileResults(...paths: ReadonlyArray<string>) {
  return AsyncResult.success({
    entries: paths.map((path) => ({ path, kind: "file" as const })),
    truncated: false,
  });
}

function resetSearches() {
  searches.atoms.clear();
  searches.requested.length = 0;
  return AtomRegistry.make();
}

describe("useProjectFilePickerQuery", () => {
  it("ignores stale Enter/click while a narrower search loads and opens the highlighted result once it arrives", async () => {
    const registry = resetSearches();
    const initial = searchAtom("");
    const narrowedMulti = searchAtom("d");
    const narrowedSingle = searchAtom("de");
    const setOpen = vi.fn();

    // Isolated picker test; no router navigation is exercised.
    await using screen = await render(
      <RegistryContext.Provider value={registry}>
        <ProjectFilePicker setOpen={setOpen} />
      </RegistryContext.Provider>,
      { router: false },
    );
    using openFile = vi
      .spyOn(useRightPanelStore.getState(), "openFile")
      .mockImplementation(() => {});

    await vi.waitFor(() => expect(searches.requested).toContain(""));
    registry.set(initial, fileResults("src/alpha.ts", "src/beta.ts", "src/gamma.ts"));
    await expect.element(screen.getByRole("option", { name: /beta\.ts/ })).toBeVisible();

    const search = screen.getByPlaceholder("Search files…");
    await userEvent.type(search, "d");
    await userEvent.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(searches.requested).toContain("d"));

    registry.set(narrowedMulti, fileResults("src/alpha.ts", "src/delta.ts"));
    await expect
      .element(screen.getByRole("option", { name: /delta\.ts/ }))
      .toHaveAttribute("data-active", "true");

    await userEvent.type(search, "e");
    await vi.waitFor(() => expect(searches.requested).toContain("de"));

    await userEvent.keyboard("{Enter}");
    await screen.getByRole("option", { name: /alpha\.ts/ }).click();
    expect(openFile).not.toHaveBeenCalled();
    expect(setOpen).not.toHaveBeenCalled();

    await userEvent.keyboard("{ArrowDown}");

    registry.set(narrowedSingle, fileResults("src/delta.ts"));
    await expect
      .element(screen.getByRole("option", { name: /delta\.ts/ }))
      .toHaveAttribute("data-active", "true");

    await userEvent.keyboard("{Enter}");
    expect(openFile).toHaveBeenCalledExactlyOnceWith(activeThreadRef, "src/delta.ts");
    expect(setOpen).toHaveBeenCalledWith(false);
  });
});

it("clears immediately and does not restore the prior value when typing again", async () => {
  function Probe({
    query,
    clearImmediately = true,
  }: {
    query: string;
    clearImmediately?: boolean;
  }) {
    const value = useDebouncedValue(
      query,
      60_000,
      clearImmediately ? (next) => !next.trim() : undefined,
    );
    return <output>{JSON.stringify(value)}</output>;
  }

  await using screen = await render(<Probe query="alpha" />, { router: false, locale: false });
  expect(screen.container.textContent).toBe('"alpha"');
  await screen.rerender(<Probe query="   " />);
  expect(screen.container.textContent).toBe('"   "');
  await screen.rerender(<Probe query="beta" />);
  expect(screen.container.textContent).toBe('"   "');

  // Composer callers which accept an empty search retain normal debouncing.
  await screen.rerender(<Probe key="composer" query="alpha" clearImmediately={false} />);
  await screen.rerender(<Probe key="composer" query="" clearImmediately={false} />);
  expect(screen.container.textContent).toBe('"alpha"');
});

it("does not display cached entries from before clearing a path search", async () => {
  const registry = resetSearches();
  const before = searchAtom("alpha");
  const after = searchAtom("beta");
  registry.set(before, fileResults("src/alpha.ts"));
  function Probe({ query }: { query: string }) {
    const result = useProjectPathSearch(
      { environmentId: primaryEnvironmentId, cwd: "/repo", query },
      20,
    );
    return <output>{result.entries.map((entry) => entry.path).join(",")}</output>;
  }
  const ui = (query: string) => (
    <RegistryContext.Provider value={registry}>
      <Probe query={query} />
    </RegistryContext.Provider>
  );
  await using screen = await render(ui("alpha"), { router: false });
  await expect.element(screen.getByRole("status")).toHaveTextContent("src/alpha.ts");
  await screen.rerender(ui(" "));
  expect(screen.container.textContent).toBe("");
  await screen.rerender(ui("beta"));
  expect(screen.container.textContent).toBe("");
  await vi.waitFor(() => expect(searches.requested).toContain("beta"));
  expect(screen.container.textContent).toBe("");
  registry.set(after, fileResults("src/beta.ts"));
  await expect.element(screen.getByRole("status")).toHaveTextContent("src/beta.ts");
});
