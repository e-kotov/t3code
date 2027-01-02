import "~/index.css";
import {
  BearerConnectionProfile,
  BearerConnectionTarget,
  type ConnectionCatalogEntry,
  type ConnectionRoute,
  mergeLearnedRoutes,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Option from "effect/Option";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

vi.mock(import("~/state/session"), async (importOriginal) => ({
  ...(await importOriginal()),
  usePreparedConnection: (() => Option.none()) as never,
}));

vi.mock(import("~/state/use-atom-command"), async (importOriginal) => ({
  ...(await importOriginal()),
  useAtomCommand: vi.fn() as never,
}));

import { render } from "../../../test/render";
import type { EnvironmentPresentation } from "~/state/environments";
import { useAtomCommand } from "~/state/use-atom-command";
import { EnvironmentRoutesList } from "./EnvironmentRoutesList";

const ENVIRONMENT_ID = EnvironmentId.make("environment-1");

function direct(id: string, httpBaseUrl: string): ConnectionRoute {
  return {
    target: new BearerConnectionTarget({
      environmentId: ENVIRONMENT_ID,
      label: "Desk",
      connectionId: id,
    }),
    profile: Option.some(
      new BearerConnectionProfile({
        connectionId: id,
        environmentId: ENVIRONMENT_ID,
        label: "Desk",
        httpBaseUrl,
        wsBaseUrl: httpBaseUrl.replace(/^http/, "ws"),
      }),
    ),
  };
}

const LAN = direct("lan", "http://192.168.1.10:3773/");

function routesList(routes: ReadonlyArray<ConnectionRoute>) {
  const [first, ...rest] = routes;
  const entry: ConnectionCatalogEntry = {
    target: first!.target,
    profile: first!.profile,
    alternateRoutes: rest,
    enabled: true,
  };
  const environment: EnvironmentPresentation = {
    environmentId: ENVIRONMENT_ID,
    label: "Desk",
    displayUrl: null,
    relayManaged: false,
    pinned: false,
    entry,
    connection: { phase: "available", error: null, traceId: null },
    serverConfig: null,
    refusedRouteIds: [],
  };
  return <EnvironmentRoutesList environment={environment} onAddRoute={() => undefined} />;
}

it("does not offer to remove the only route a found-automatically route depends on", async () => {
  const paired: ConnectionCatalogEntry = {
    target: LAN.target,
    profile: LAN.profile,
    alternateRoutes: [],
    enabled: true,
  };
  const learned = mergeLearnedRoutes({
    entry: paired,
    activeRoute: LAN,
    reported: [{ httpBaseUrl: "https://desk.tail1234.ts.net/", kind: "tailnet" }],
    allowInsecure: true,
  })!;
  await using screen = await render(routesList(learned));
  await expect.element(screen.getByText(/found automatically/)).toBeVisible();

  expect(screen.getByRole("button", { name: "Remove LAN route" }).elements()).toHaveLength(0);
});

const TAILNET = direct("tailnet", "https://desk.tail1234.ts.net/");
const OTHER = direct("other", "https://desk.example.com/");

it("does not drop LAN onto the route that replaces its target under a stationary pointer", async () => {
  const command = vi.fn(async () => ({ _tag: "Success" }));
  vi.mocked(useAtomCommand).mockReturnValue(command as never);
  await using screen = await render(routesList([LAN, TAILNET, OTHER]));
  const handle = screen.getByRole("button", { name: "Reorder LAN, position 1" });
  const center = (node: Element) => {
    const rect = node.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };
  const startDrag = async () => {
    const node = handle.element();
    const { x, y } = center(node);
    const targetY = center(
      screen.getByRole("button", { name: /Reorder .*position 2/ }).element(),
    ).y;
    const pointer = (type: string, clientY: number) =>
      node.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          isPrimary: true,
          pointerId: 1,
          pointerType: "mouse",
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: x,
          clientY,
        }),
      );
    pointer("pointerdown", y);
    pointer("pointermove", y + 6);
    await expect.element(handle).toHaveAttribute("aria-pressed", "true");
    pointer("pointermove", targetY);
    return () => pointer("pointerup", targetY);
  };

  const drop = await startDrag();
  await expect.element(page.getByText(/moved over droppable area tailnet/)).toBeInTheDocument();
  await screen.rerender(routesList([LAN, OTHER]));
  await expect.element(page.getByText(/moved over droppable area other/)).toBeInTheDocument();
  drop();
  await expect.element(handle).not.toHaveAttribute("aria-pressed", "true");
  expect(command).not.toHaveBeenCalled();
  await expect.element(handle).toBeVisible();
  await expect
    .element(page.getByText(/Dragging was cancelled\. Draggable item lan was dropped/))
    .toBeInTheDocument();

  // The cancelled drag can still be animating rows back to their resting positions.
  // Wait for the actual geometry, not an arbitrary animation delay, before capturing the retry target.
  await vi.waitFor(async () => {
    const rows = [...handle.element().closest("ol")!.querySelectorAll(":scope > li")];
    expect(rows).toHaveLength(2);
    const before = rows.map(center);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (const [index, row] of rows.entries()) {
      const transform = getComputedStyle(row).transform;
      expect(transform === "none" || new DOMMatrixReadOnly(transform).isIdentity).toBe(true);
      expect(
        row
          .getAnimations()
          .filter((animation) => animation.pending || animation.playState === "running"),
      ).toHaveLength(0);
      expect(center(row)).toEqual(before[index]);
    }
  });

  const retry = await startDrag();
  await expect.element(page.getByText(/moved over droppable area other/)).toBeInTheDocument();
  retry();
  await expect
    .element(screen.getByRole("button", { name: "Reorder LAN, position 2" }))
    .toBeVisible();
  expect(command).toHaveBeenCalledExactlyOnceWith({
    environmentId: ENVIRONMENT_ID,
    routeIds: ["other", "lan"],
  });
});
