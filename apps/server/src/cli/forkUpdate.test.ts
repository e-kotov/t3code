import { assert, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { cliReleaseIndexPageUrl } from "@t3tools/shared/forkCliRelease";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { resolveNewestVersion } from "./update.ts";

it.effect("finds EK releases through authenticated fork pagination", () =>
  Effect.gen(function* () {
    const pages: string[] = [];
    const httpClient = HttpClient.make((request) => {
      const url = new URL(request.url);
      assert.equal(url.pathname, "/repos/e-kotov/t3code/releases");
      assert.equal(request.headers.authorization, "Bearer gh-token");
      const page = url.searchParams.get("page") ?? "";
      pages.push(`${page}/${url.searchParams.get("per_page")}`);
      const tag_name = page === "1" ? "v1.2.4-nightly.20260101.1" : "v1.2.3-ek.2";
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json([{ tag_name }])));
    });
    const version = yield* resolveNewestVersion(
      "ek",
      undefined,
      undefined,
      cliReleaseIndexPageUrl,
    ).pipe(
      Effect.provideService(HostProcess.Environment, { GH_TOKEN: "gh-token" }),
      Effect.provideService(HttpClient.HttpClient, httpClient),
    );
    assert.equal(version, "1.2.3-ek.2");
    assert.deepStrictEqual(pages, ["1/20", "1/100", "2/100"]);
  }),
);

it.effect("uses --github-token to resolve draft preview releases", () =>
  Effect.gen(function* () {
    const authHeaders: Array<string | undefined> = [];
    const httpClient = HttpClient.make((request) => {
      assert.equal(new URL(request.url).pathname, "/repos/e-kotov/t3code/releases");
      authHeaders.push(request.headers.authorization);
      const releases =
        request.headers.authorization === "Bearer cli-token"
          ? [
              { tag_name: "v1.2.5", draft: true },
              { tag_name: "v1.2.5-preview.20261112.4603", draft: true },
              { tag_name: "v1.2.4" },
              { tag_name: "v1.2.6-ek.2", draft: true },
              { tag_name: "v1.2.6-ek.1" },
            ]
          : [{ tag_name: "v1.2.4" }];
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(releases)));
    });

    const previewVersion = yield* resolveNewestVersion(
      "preview",
      "cli-token",
      undefined,
      cliReleaseIndexPageUrl,
    ).pipe(
      Effect.provideService(HostProcess.Environment, { GH_TOKEN: "env-token" }),
      Effect.provideService(HttpClient.HttpClient, httpClient),
    );
    assert.equal(previewVersion, "1.2.5-preview.20261112.4603");
    assert.deepStrictEqual(authHeaders, ["Bearer cli-token"]);

    // Stable still ignores draft releases even when authenticated.
    const stableVersion = yield* resolveNewestVersion(
      "stable",
      "cli-token",
      undefined,
      cliReleaseIndexPageUrl,
    ).pipe(
      Effect.provideService(HostProcess.Environment, {}),
      Effect.provideService(HttpClient.HttpClient, httpClient),
    );
    assert.equal(stableVersion, "1.2.4");
    const forkVersion = yield* resolveNewestVersion(
      "ek",
      "cli-token",
      undefined,
      cliReleaseIndexPageUrl,
    ).pipe(
      Effect.provideService(HostProcess.Environment, {}),
      Effect.provideService(HttpClient.HttpClient, httpClient),
    );
    assert.equal(forkVersion, "1.2.6-ek.1");
  }),
);

it.effect("explains how to authenticate when no preview is visible", () =>
  Effect.gen(function* () {
    const unauthenticated = yield* resolveNewestVersion("preview").pipe(
      Effect.flip,
      Effect.provideService(HostProcess.Environment, {}),
      Effect.provideService(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.succeed(HttpClientResponse.fromWeb(request, Response.json([]))),
        ),
      ),
    );
    assert.equal(
      unauthenticated.message,
      "No published preview release was found. If it's behind auth, run `t3 update --channel preview --github-token $(gh auth token)`.",
    );
  }),
);
