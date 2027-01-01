import { recognizeRemoteWith } from "@t3tools/source-control-core/shared/definition";
import { describe, expect, it } from "vite-plus/test";

import { definition } from "./definition.ts";

const parse = (url: string) => definition.parseChangeRequestUrl(new URL(url));

describe("GitHub change request URLs", () => {
  it("reads a pull request on any host, lower-casing host and repository", () => {
    expect(parse("https://github.com/T3Tools/T3Code/pull/123/files?w=1#diff")).toEqual({
      host: "github.com",
      repository: "t3tools/t3code",
      number: 123,
      repositoryUrl: "https://github.com/T3Tools/T3Code",
    });
    expect(parse("https://GHE.Example.com:8443/acme/web/pull/42/")).toEqual({
      host: "ghe.example.com",
      repository: "acme/web",
      number: 42,
      repositoryUrl: "https://ghe.example.com:8443/acme/web",
    });
  });

  it("builds pull request URLs below the repository, keeping an HTTP remote's origin", () => {
    expect(
      definition.changeRequestUrl({
        host: "github.acme.test",
        repository: "platform/api",
        number: 7,
        remoteUrl: "http://token@github.acme.test:8443/team/default.git",
      }),
    ).toBe("http://github.acme.test:8443/platform/api/pull/7");
    for (const remoteUrl of [
      "git@github.acme.test:team/default.git",
      "git://github.acme.test/team/default.git",
      "http://other.test/team/default.git",
    ]) {
      expect(
        definition.changeRequestUrl({
          host: "github.acme.test",
          repository: "platform/api",
          number: 9,
          remoteUrl,
        }),
        remoteUrl,
      ).toBe("https://github.acme.test/platform/api/pull/9");
    }
    expect(
      definition.changeRequestUrl({
        host: "github.com",
        repository: "pull/1",
        number: 43,
        webUrl: "https://github.com/pull/1",
      }),
    ).toBe("https://github.com/pull/1/pull/43");
  });

  it("turns GitHub's shared issue route into a pull request candidate", () => {
    const candidate = (url: string) =>
      definition.changeRequestUrlFromReferenceAutolink(new URL(url));
    expect(candidate("https://github.com/pingdotgg/t3code/issues/8600#issuecomment-1")).toBe(
      "https://github.com/pingdotgg/t3code/pull/8600#issuecomment-1",
    );
    expect(candidate("https://code.github.example.com/acme/web/issues/42")).toBe(
      "https://code.github.example.com/acme/web/pull/42",
    );
    expect(candidate("https://github.com/pingdotgg/t3code/issues/not-a-number")).toBeNull();
    expect(candidate("https://code.example.test/acme/web/issues/42")).toBeNull();
  });
});

describe("GitHub commit URLs", () => {
  const parseCommit = (url: string) => definition.parseCommitUrl(new URL(url), false);

  it("reads pull request changes commit URLs and rejects ranges or files paths", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(parseCommit(`https://github.com/t3tools/t3code/pull/42/changes/${sha}`)).toEqual({
      host: "github.com",
      repository: "t3tools/t3code",
      sha,
    });
    for (const url of [
      `https://github.com/t3tools/t3code/pull/42/changes/${sha}..${sha}`,
      `https://github.com/t3tools/t3code/pull/42/files/${sha}`,
    ]) {
      expect(parseCommit(url), url).toBeNull();
    }
  });
});

describe("GitHub CLI commands", () => {
  it("recognizes shell pull request creates, including gh's `new` alias", () => {
    for (const command of ["gh pr create --fill", "gh pr new --fill"]) {
      expect(definition.changeRequestCreateCommand.test(command), command).toBe(true);
    }
    expect(definition.changeRequestCreateCommand.test("gh pr view 7")).toBe(false);
  });
});

describe("GitHub remotes", () => {
  const recognize = (url: string) => recognizeRemoteWith(definition, url);

  it("recognises github.com, ghe.com subdomains and hosts with a github label", () => {
    expect(recognize("deploy@github.com:owner/repo.git")).toEqual({
      kind: "github",
      name: "GitHub",
      baseUrl: "https://github.com",
    });
    expect(recognize("https://acme.ghe.com/owner/repo.git")).toEqual({
      kind: "github",
      name: "GitHub Self-Hosted",
      baseUrl: "https://acme.ghe.com",
    });
    expect(recognize("git@acme.ghe.com:owner/repo.git")?.kind).toBe("github");
    expect(recognize("https://github.example.com:8443/owner/repo.git")?.baseUrl).toBe(
      "https://github.example.com:8443",
    );
  });
});

describe("GitHub media URLs", () => {
  const media = (url: string) => definition.mediaUrl(new URL(url));

  it("fetches every spelling of an upload or committed file from one canonical URL", () => {
    expect(
      media("https://github.com/user-attachments/assets/1a1842fb-6383-492f-873c-57aa0033fa6c"),
    ).toEqual({
      fetchUrl: "https://github.com/user-attachments/assets/1a1842fb-6383-492f-873c-57aa0033fa6c",
      fileName: "1a1842fb-6383-492f-873c-57aa0033fa6c",
      kind: "unknown",
      immutable: true,
    });
    expect(media("https://github.com/owner/repo/blob/main/docs/shot.png")).toEqual({
      fetchUrl: "https://raw.githubusercontent.com/owner/repo/main/docs/shot.png",
      fileName: "shot.png",
    });
    expect(media("https://github.com/owner/repo/assets/45952064/1a1842fb")).toEqual({
      fetchUrl: "https://github.com/owner/repo/assets/45952064/1a1842fb",
      fileName: "1a1842fb",
      kind: "unknown",
      immutable: true,
    });
    expect(media("https://media.githubusercontent.com/media/owner/repo/main/a.mp4")).toEqual({
      fetchUrl: "https://media.githubusercontent.com/media/owner/repo/main/a.mp4",
      fileName: "a.mp4",
    });
    expect(media("https://raw.githubusercontent.com/o/r/main/100%.png")?.fileName).toBe("100%.png");
    expect(
      media("https://github.com/owner/repo/releases/download/v1%2Btest/shot%20%231%25.png?x=1#a"),
    ).toEqual({
      fetchUrl: "https://github.com/owner/repo/releases/download/v1%2Btest/shot%20%231%25.png",
      fileName: "shot #1%.png",
    });
    expect(
      media("https://www.github.com/owner/repo/releases/download/release%2Fv1/shot.png")?.fetchUrl,
    ).toBe("https://github.com/owner/repo/releases/download/release%2Fv1/shot.png");
  });

  it("claims nothing a request without a credential loads just as well", () => {
    for (const url of [
      "https://example.com/shot.png",
      "http://github.com/user-attachments/assets/1a1842fb",
      "https://github.com/owner/repo/pull/1",
      "https://github.com/owner/repo/blob/main/",
      "https://objects.githubusercontent.com/github-production-user-asset/shot.png",
      "https://user:password@github.com/owner/repo/releases/download/v1/shot.png",
      "https://github.com/owner/repo/releases/download/v1/shot%2Fprivate.png",
    ]) {
      expect(media(url), url).toBeNull();
    }
  });
});

describe("GitHub repository page URLs", () => {
  const repositoryUrl = (url: string) => definition.repositoryUrlFromPage(new URL(url), false);

  it("recognizes additional repository pages without claiming site routes", () => {
    for (const route of [
      "search",
      "find/main",
      "community",
      "codespaces",
      "pkgs/container/app",
      "queue/main",
    ]) {
      expect(repositoryUrl("https://github.com/acme/repo/" + route + "?x=1#y")).toBe(
        "https://github.com/acme/repo",
      );
    }
    expect(
      definition.repositoryUrlFromPage(
        new URL("https://token@custom.example:8443/acme/repo/search"),
        true,
      ),
    ).toBe("https://token@custom.example:8443/acme/repo");
    for (const url of [
      "https://github.com/Settings/foo/search",
      "https://github.com/codespaces/foo/find",
      "https://github.com/notifications/foo/community",
      "https://github.com/%73ettings/foo/pkgs/container/app",
      "https://github.com/Settings/foo/queue/main",
      "https://github.com/%73ettings/foo/search",
      "https://github.com/a%2Fb/repo/search",
      "https://github.com/acme/r%23po/search",
      "https://github.com/acme/repo/search-extra",
      "https://example.test/acme/repo/search",
    ]) {
      expect(repositoryUrl(url), url).toBeNull();
    }
  });

  it.each(["new/main/docs?filename=guide.md", "upload/main", "delete/main/README.md"])(
    "recognizes file-edit page %s",
    (page) => {
      expect(repositoryUrl(`https://github.com/acme/repo/${page}`)).toBe(
        "https://github.com/acme/repo",
      );
    },
  );

  it.each([
    "https://github.com/Settings/foo/new/main",
    "https://github.com/new/foo/upload/main",
    "https://github.com/upload/foo/delete/main",
    "https://github.com/delete/foo/new/main",
    "https://github.com/%73ettings/foo/upload/main",
    "https://github.com/a%2Fb/repo/delete/main",
    "https://github.com/acme/r%23po/new/main",
    "https://github.com/acme/repo/new-extra",
    "https://example.test/acme/repo/upload/main",
  ])("does not claim unrelated file-edit page %s", (url) => {
    expect(repositoryUrl(url)).toBeNull();
  });

  it("recognizes the singular fork page through the strict repository parser", () => {
    expect(repositoryUrl("https://github.com/owner/repo/fork?owner=target#form")).toBe(
      "https://github.com/owner/repo",
    );
    expect(repositoryUrl("https://github.com/owner/repo/forks")).toBe(
      "https://github.com/owner/repo",
    );
    expect(
      definition.repositoryUrlFromPage(
        new URL("https://code.example.test:8443/acme/repo/fork"),
        true,
      ),
    ).toBe("https://code.example.test:8443/acme/repo");
    for (const url of [
      "https://github.com/fork/repo/fork",
      "https://github.com/settings/repo/fork",
      "https://github.com/FORK/repo/fork",
      "https://github.com/%66ork/repo/fork",
      "https://github.com/owner/%2e%2e/fork",
      "https://github.com/owner/repo%2edot/fork",
      "https://github.com/a%2Fb/repo/fork",
      "https://github.com/owner/repo/fork-extra",
      "https://github-com.example.test/owner/repo/fork",
      "https://code.example.test/acme/repo/fork",
    ]) {
      expect(repositoryUrl(url), url).toBeNull();
    }
  });

  it.each(["insights", "custom-properties", "attestations"])(
    "recognizes strict additional page %s without claiming reserved owners",
    (page) => {
      expect(repositoryUrl(`https://github.com/acme/repo/${page}/details?x=1#top`)).toBe(
        "https://github.com/acme/repo",
      );
      expect(
        definition.repositoryUrlFromPage(
          new URL(`https://code.example.test:8443/acme/repo/${page}?x=1#top`),
          true,
        ),
      ).toBe("https://code.example.test:8443/acme/repo");
      for (const url of [
        `https://github.com/Settings/repo/${page}`,
        `https://github.com/INSIGHTS/repo/${page}`,
        `https://github.com/Custom-Properties/repo/${page}`,
        `https://github.com/ATTESTATIONS/repo/${page}`,
        `https://github.com/%69nsights/repo/${page}`,
        `https://github.com/a%2Fb/repo/${page}`,
        `https://github.com/acme/r%23po/${page}`,
        `https://github.com/acme/r%2epo/${page}`,
        `https://github.com/acme/%2e%2e/${page}`,
        `https://github.com/acme/repo/${page}-extra`,
        `https://example.test/acme/repo/${page}`,
      ]) {
        expect(repositoryUrl(url), url).toBeNull();
      }
    },
  );

  it("recognizes the contribute page through the strict repository parser", () => {
    expect(repositoryUrl("https://github.com/acme/repo/contribute?x=1#top")).toBe(
      "https://github.com/acme/repo",
    );
    expect(
      definition.repositoryUrlFromPage(
        new URL("https://code.example.test:8443/acme/repo/contribute"),
        true,
      ),
    ).toBe("https://code.example.test:8443/acme/repo");
    for (const url of [
      "https://github.com/Contribute/repo/contribute",
      "https://github.com/%63ontribute/repo/contribute",
      "https://github.com/a%2Fb/repo/contribute",
      "https://github.com/acme/r%23po/contribute",
      "https://github.com/acme/repo%2edot/contribute",
      "https://github.com/acme/%2e%2e/contribute",
      "https://github.com/acme/repo/contribute-extra",
      "https://github-com.example.test/acme/repo/contribute",
      "https://code.example.test/acme/repo/contribute",
    ]) {
      expect(repositoryUrl(url), url).toBeNull();
    }
  });

  it("normalizes repository pages and bare URLs while leaving reserved and unknown paths alone", () => {
    expect(repositoryUrl("https://github.com/o/r?tab=readme-ov-file#readme")).toBe(
      "https://github.com/o/r",
    );
    expect(repositoryUrl("https://github.com/o/r.git?ref=main")).toBe("https://github.com/o/r.git");
    expect(repositoryUrl("https://github.com/o/r/pulls")).toBe("https://github.com/o/r");
    for (const page of [
      "rules",
      "contributors",
      "archive/refs/heads/main.zip",
      "tarball/main",
      "zipball/main",
      "releases.atom",
      "tags.atom",
    ]) {
      expect(repositoryUrl(`https://github.com/o/r/${page}`), page).toBe("https://github.com/o/r");
      expect(repositoryUrl(`https://github.com/settings/r/${page}`), page).toBeNull();
      expect(repositoryUrl(`https://github.com/o%2Fr/r/${page}`), page).toBeNull();
    }
    expect(repositoryUrl("https://github.com/o/r/settings/branches?x=1")).toBe(
      "https://github.com/o/r",
    );
    expect(repositoryUrl("https://github.acme.test:8443/o/r/deployments")).toBe(
      "https://github.acme.test:8443/o/r",
    );
    expect(repositoryUrl("https://github.com/o/r/security/advisories")).toBe(
      "https://github.com/o/r",
    );
    expect(repositoryUrl("https://token@acme.ghe.com:8443/o/r/releases/tag/v1?x=1#y")).toBe(
      "https://token@acme.ghe.com:8443/o/r",
    );
    for (const url of [
      "https://github.com/orgs/pingdotgg/discussions",
      "https://github.com/pulls/review-requested?query=foo",
      "https://github.com/o/r/commit-list",
      "https://github.com/organizations/o/settings",
      "https://github.com/o/r/settings-extra",
      "https://example.test/o/r/deployments",
    ]) {
      expect(repositoryUrl(url), url).toBeNull();
    }
  });
});
