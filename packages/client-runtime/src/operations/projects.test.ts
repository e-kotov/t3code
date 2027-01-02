import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  type SourceControlDiscoveryResult,
  SourceControlProviderKind,
} from "@t3tools/contracts/sourceControl";
import * as Option from "effect/Option";

import {
  findExistingAddProject,
  getCloneDestinationForPickedFolder,
  getCloneDestinationPath,
  getCloneDirectoryLeafName,
  getCloneDirectoryName,
  getCloneDirectoryPath,
  type KnownSourceControlHosts,
  normalizePastedCloneUrl,
  projectSubdirectory,
  resolveAddProjectEnvironment,
} from "./projects.ts";
import type { EnvironmentProject } from "../state/models.ts";

describe("add project shared logic", () => {
  it("routes owner/repository shorthand to GitHub over HTTPS", () => {
    expect(normalizePastedCloneUrl("imputnet/helium")).toBe(
      "https://github.com/imputnet/helium.git",
    );
    expect(normalizePastedCloneUrl("  pingdotgg/t3code  ")).toBe(
      "https://github.com/pingdotgg/t3code.git",
    );
  });

  it("keeps explicit clone URLs and local paths unchanged", () => {
    expect(normalizePastedCloneUrl("https://gitlab.com/group/project.git")).toBe(
      "https://gitlab.com/group/project.git",
    );
    expect(normalizePastedCloneUrl("git@github.com:owner/repo.git")).toBe(
      "git@github.com:owner/repo.git",
    );
    expect(normalizePastedCloneUrl("group/subgroup/project")).toBe("group/subgroup/project");
    expect(normalizePastedCloneUrl("/srv/git/repo.git")).toBe("/srv/git/repo.git");
    for (const gitlabProject of [
      "https://gitlab.com/groups/gitlab-org/-/epics/7023",
      "https://gitlab.com/acme/tools/src/branch/worker.git",
      "https://scm.example.test/acme/tools/src/branch/worker.git",
      "https://scm.example.test/acme/tools/src/branch/worker",
      "https://scm.example.test/team/repo/src/branch/main/-/README.md",
      "https://forgejo.example.test/a/b/src/branch/mount/team/repo.git",
    ]) {
      expect(normalizePastedCloneUrl(gitlabProject)).toBe(gitlabProject);
    }
  });

  it("normalizes only a single public GitHub repository shorthand in gh clone commands", () => {
    const url = "https://github.com/octocat/Hello-World.git";
    for (const command of [
      "gh repo clone octocat/Hello-World",
      "gh repo clone octocat/Hello-World.git",
      "gh\trepo\tclone\toctocat/Hello-World",
    ]) {
      expect(normalizePastedCloneUrl(command)).toBe(url);
    }
    expect(normalizePastedCloneUrl("gh repo clone my_org/repo")).toBe(
      "https://github.com/my_org/repo.git",
    );
    expect(normalizePastedCloneUrl("my_org/repo")).toBe("my_org/repo");
    expect(normalizePastedCloneUrl("git clone my_org/repo")).toBe("git clone my_org/repo");
    for (const command of [
      "gh\nrepo clone octocat/Hello-World",
      "gh repo\nclone octocat/Hello-World",
      "gh repo clone\noctocat/Hello-World",
      "gh repo clone --depth 1 octocat/Hello-World",
      "gh repo clone octocat/Hello-World -- --depth 1",
      "gh repo clone octocat/Hello-World target",
      'gh repo clone "octocat/Hello-World"',
      "gh repo clone octocat/Hello-World;pwd",
      "gh repo clone $(pwd)",
      "gh repo clone _org/repo",
      "gh repo clone org_/repo",
      "gh repo clone enterprise.example/octocat/Hello-World",
    ]) {
      expect(normalizePastedCloneUrl(command)).toBe(command);
    }
  });

  it("normalizes explicit GitHub URL and SSH gh clone commands without relaxing the grammar", () => {
    const url = "https://github.com/octocat/Hello-World.git";
    for (const remote of [
      url,
      "git@github.com:octocat/Hello-World.git",
      "ssh://git@github.com/octocat/Hello-World.git",
    ]) {
      expect(normalizePastedCloneUrl(`gh repo clone ${remote}`)).toBe(remote);
    }
    const enterprise = "https://code.example.com/acme/web.git";
    const known: KnownSourceControlHosts = {
      discovery: null,
      settings: { sourceControlHosts: { github: { tokens: { "code.example.com": "••••••" } } } },
      projects: [],
    };
    expect(normalizePastedCloneUrl(`gh repo clone ${enterprise}`, known)).toBe(enterprise);
    expect(normalizePastedCloneUrl(`gh repo clone ${enterprise}`)).toBe(
      `gh repo clone ${enterprise}`,
    );
    for (const unchanged of [
      "gh repo clone https://gitlab.com/group/project.git",
      "gh repo clone https://github.com.example.com/acme/web.git",
      `gh repo clone ${url} destination`,
      `gh repo clone --depth 1 ${url}`,
      `gh repo clone "${url}"`,
      `gh repo clone\n${url}`,
      `gh repo clone ${url}>file`,
      `gh repo clone ${url}\`echo\``,
      `gh repo clone ${url}$(whoami)`,
      `gh repo clone ${url}\\suffix`,
    ]) {
      expect(normalizePastedCloneUrl(unchanged, known)).toBe(unchanged);
    }
  });

  it("clones a git:// address without broadening the command grammar", () => {
    const url = "git://git.kernel.org/pub/scm/git/git.git";
    expect(normalizePastedCloneUrl(`git clone ${url}`)).toBe(url);
    expect(normalizePastedCloneUrl(`git clone ${url};pwd`)).toBe(`git clone ${url};pwd`);
    expect(normalizePastedCloneUrl("gh repo clone git://github.com/acme/repo.git")).toBe(
      "gh repo clone git://github.com/acme/repo.git",
    );
  });

  it("clones the repository when given a git clone command", () => {
    const url = "https://github.com/octocat/Hello-World.git";
    expect(normalizePastedCloneUrl(`git clone ${url}`)).toBe(url);
    const azureSsh = "contoso@vs-ssh.visualstudio.com:v3/contoso/project/repo";
    expect(normalizePastedCloneUrl(`git clone ${azureSsh}`)).toBe(azureSsh);
    expect(normalizePastedCloneUrl(`gh repo clone ${azureSsh}`)).toBe(`gh repo clone ${azureSsh}`);
    expect(normalizePastedCloneUrl("git clone git@github.com:octocat/Hello-World.git")).toBe(
      "git@github.com:octocat/Hello-World.git",
    );
    expect(normalizePastedCloneUrl("git clone ssh://git@github.com/octocat/Hello-World.git")).toBe(
      "ssh://git@github.com/octocat/Hello-World.git",
    );
    for (const unchanged of [
      `git clone --depth 1 ${url}`,
      "git clone demo.git",
      "git clone --upload-pack=user@host:path",
      "git clone -user@host:path",
      "git clone user@host",
      "git clone user@host:path;pwd",
      "git clone user@host:path$(whoami)",
      `git clone ${url} destination`,
      `git clone "${url}"`,
      `git\nclone ${url}`,
      `git clone ${url}>file`,
      `git clone ${url}\`echo\``,
      `git clone ${url}$(whoami)`,
      `git clone ${url}\\suffix`,
    ]) {
      expect(normalizePastedCloneUrl(unchanged)).toBe(unchanged);
    }
  });

  it.each(["forks", "stars", "watchers"])(
    "recognizes public root Forgejo repository page %s without inferring mounts or ports",
    (page) => {
      for (const host of ["codeberg.org", "gitea.com"]) {
        expect(normalizePastedCloneUrl(`https://${host}/owner/repo/${page}/?x=1#top`)).toBe(
          `https://${host}/owner/repo`,
        );
        for (const url of [
          `https://${host}/OWNER/-/${page}?x=1#top`,
          `https://${host}/owner/%2d/${page}`,
          `https://${host}/owner/%2D/${page}`,
          `https://${host}/Explore/repo/${page}`,
          `https://${host}/ORG/repo/${page}`,
          `https://${host}/%6frg/repo/${page}`,
          `https://${host}/a%2Fb/repo/${page}`,
          `https://${host}/owner/r%2epo/${page}`,
          `https://${host}/owner/r%23po/${page}`,
          `https://${host}/owner/repo/${page}-extra`,
          `https://${host}/owner/repo/${page}/extra`,
          `https://${host}:8443/owner/repo/${page}`,
          `http://${host}/owner/repo/${page}`,
          `https://user@${host}/owner/repo/${page}`,
          `https://${host}/mount/owner/repo/${page}`,
          `https://forgejo.example.test/owner/repo/${page}`,
          `https://other.example.test/owner/repo/${page}`,
        ]) {
          expect(normalizePastedCloneUrl(url), url).toBe(url);
        }
      }
    },
  );

  it("clones the repository when given a page URL copied from the browser", () => {
    for (const [pageUrl, pageRoute, repository] of [
      ["https://github.com/pingdotgg/t3code/tree/main", "/tree/", "t3code"],
      ["https://gitlab.com/gitlab-org/gitlab-runner/-/tree/main", "/-/", "gitlab-runner"],
      ["https://git.cafe/pingdotgg/t3code/tree/main", "/tree/", "t3code"],
      ["https://gitlab.example.test/g/p/-/blob/main/src/branch/x", "/-/", "p"],
      ["https://code.company.test/g/p/-/tree/main", "/-/", "p"],
      ["https://github.com/pingdotgg/t3code/tree/release.git", "/tree/", "t3code"],
      ["https://github.com/pingdotgg/pull/pull/3/files", "/pull/pull", "pull"],
    ] as const) {
      const cloneUrl = normalizePastedCloneUrl(pageUrl);
      expect(cloneUrl).not.toContain(pageRoute);
      expect(getCloneDirectoryName(cloneUrl)).toBe(repository);
    }
    expect(
      normalizePastedCloneUrl("https://alice:example@bitbucket.org/workspace/repo/src/master/"),
    ).toBe("https://alice:example@bitbucket.org/workspace/repo");

    for (const [pageUrl, repositoryUrl] of [
      [
        "https://bitbucket.org/workspace/repo#markdown-header-installation",
        "https://bitbucket.org/workspace/repo",
      ],
      [
        "https://bitbucket.org/workspace/repo/pull-requests/5",
        "https://bitbucket.org/workspace/repo",
      ],
      [
        "https://bitbucket.org/workspace/repo/commits/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "https://bitbucket.org/workspace/repo",
      ],
      [
        "https://bitbucket.org/workspace/pull-requests",
        "https://bitbucket.org/workspace/pull-requests",
      ],
      ["https://gitlab.com/gitlab-org/cli#installation", "https://gitlab.com/gitlab-org/cli"],
      [
        "https://gitlab.example.test:8443/group/sub/repo/?ref_type=heads#usage",
        "https://gitlab.example.test:8443/group/sub/repo",
      ],
      ["https://git.example.test/group/repo#usage", "https://git.example.test/group/repo#usage"],
      ["https://github.com/owner/repo/stargazers?foo#bar", "https://github.com/owner/repo"],
      [
        "https://alice:example@github.com:8443/owner/repo/watchers",
        "https://alice:example@github.com:8443/owner/repo",
      ],
      [
        "https://other.example.com/owner/repo/watchers",
        "https://other.example.com/owner/repo/watchers",
      ],
      ["https://git.cafe/pingdotgg/t3code/pull/3", "https://git.cafe/pingdotgg/t3code"],
      [
        "https://git.cafe/pingdotgg/t3code/commit/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "https://git.cafe/pingdotgg/t3code",
      ],
      ["https://git.cafe/pingdotgg/t3code/issues/3", "https://git.cafe/pingdotgg/t3code"],
      [
        "https://source.tanstack.com/@TanStack/router/pull/3",
        "https://source.tanstack.com/@TanStack/router",
      ],
      [
        "https://source.tanstack.com/%40TanStack/router/tree/main",
        "https://source.tanstack.com/@TanStack/router",
      ],
      [
        "https://source.tanstack.com/TanStack/router/tree/main",
        "https://source.tanstack.com/TanStack/router",
      ],
      [
        "https://source.tanstack.com/TanStack/router/settings",
        "https://source.tanstack.com/TanStack/router/settings",
      ],
      ["https://codeberg.org/owner/repo/releases", "https://codeberg.org/owner/repo"],
      [
        "https://codeberg.org/owner/repo/issues/?state=closed#top",
        "https://codeberg.org/owner/repo",
      ],
      ["https://codeberg.org/owner/repo/src/branch/main/a.md", "https://codeberg.org/owner/repo"],
      ["https://codeberg.org/owner/wiki/issues/3", "https://codeberg.org/owner/wiki"],
      ["https://codeberg.org/owner/releases", "https://codeberg.org/owner/releases"],
      ["https://codeberg.org/Codeberg/Design#logo", "https://codeberg.org/Codeberg/Design"],
      [
        "https://codeberg.org/owner/repo?access_token=example",
        "https://codeberg.org/owner/repo?access_token=example",
      ],
      [
        "https://me:token@gitea.example.test:3000/owner/repo/?display=source#usage",
        "https://me:token@gitea.example.test:3000/owner/repo",
      ],
      ["https://codeberg.org/user/settings#x", "https://codeberg.org/user/settings#x"],
      ["https://codeberg.org/user/settings/actions", "https://codeberg.org/user/settings/actions"],
      ["https://gitea.com/owner/repo/releases", "https://gitea.com/owner/repo"],
      ["https://gitea.com/gitea/tea/projects/1", "https://gitea.com/gitea/tea"],
      ["https://gitea.com/gitea/tea/milestone/42", "https://gitea.com/gitea/tea"],
      ["https://gitea.com/owner/repo.git", "https://gitea.com/owner/repo.git"],
      ["https://gitea.com/gitea/-/projects/1", "https://gitea.com/gitea/-/projects/1"],
      ["https://gitea.com/gitea/%2D/projects/1", "https://gitea.com/gitea/%2D/projects/1"],
      ["https://codeberg.org/owner/%2d/projects/2", "https://codeberg.org/owner/%2d/projects/2"],
      [
        "https://codeberg.org/owner/repo/projects/2?view=board#top",
        "https://codeberg.org/owner/repo",
      ],
      [
        "https://alice:example@gitea.com:8443/owner/repo/projects/3",
        "https://alice:example@gitea.com:8443/owner/repo",
      ],
      [
        "https://forgejo.example.test/git/owner/repo/projects/1",
        "https://forgejo.example.test/git/owner/repo/projects/1",
      ],
      // Below a mount path this is a repository named `wiki`.
      [
        "https://forgejo.example.test/git/owner/wiki",
        "https://forgejo.example.test/git/owner/wiki",
      ],
    ] as const) {
      expect.soft(normalizePastedCloneUrl(pageUrl)).toBe(repositoryUrl);
    }
  });

  it("clones the repository from a page on a host only the environment knows is GitHub", () => {
    const github = SourceControlProviderKind.make("github");
    const unknown: KnownSourceControlHosts = { discovery: null, settings: null, projects: [] };
    const ghLogin: SourceControlDiscoveryResult = {
      versionControlSystems: [],
      sourceControlProviders: [
        {
          kind: github,
          label: "GitHub",
          status: "available",
          version: Option.none(),
          installHint: "Install gh.",
          detail: Option.none(),
          auth: {
            status: "authenticated",
            account: Option.some("octocat"),
            host: Option.some("github.com"),
            detail: Option.none(),
            accounts: ["github.com", "code.example.com"].map((host) => ({
              host,
              account: "octocat",
              active: true,
              authenticated: true,
            })),
          },
        },
      ],
    };
    const savedToken = (token: string) => ({
      sourceControlHosts: { github: { tokens: { "code.example.com": token } } },
    });
    const project = (provider: SourceControlProviderKind) => ({
      repositoryIdentity: {
        canonicalKey: "code.example.com/acme/api",
        locator: {
          source: "git-remote" as const,
          remoteName: "origin",
          remoteUrl: "git@code.example.com:acme/api.git",
        },
        provider,
      },
    });
    const unidentified = project(SourceControlProviderKind.make("unknown"));
    const page = "https://code.example.com/acme/web/tree/main";
    for (const [source, known] of Object.entries({
      "gh login": { ...unknown, discovery: ghLogin },
      "saved token": { ...unknown, settings: savedToken("••••••") },
      project: { ...unknown, projects: [unidentified, project(github)] },
    })) {
      expect
        .soft(normalizePastedCloneUrl(page, known), source)
        .toBe("https://code.example.com/acme/web");
      const otherHost = "https://other.example.com/acme/web/tree/main";
      expect.soft(normalizePastedCloneUrl(otherHost, known), source).toBe(otherHost);
    }
    expect(
      normalizePastedCloneUrl(page, {
        ...unknown,
        settings: savedToken(""),
        projects: [unidentified],
      }),
    ).toBe(page);
  });

  it("clones the repository from any page of a Bitbucket repository", () => {
    for (const page of [
      "?at=main#usage",
      "src",
      "branches/",
      "branch/feature/login",
      "pull-requests/?state=MERGED",
      "pipelines#latest",
      "downloads/",
    ]) {
      const cloneUrl = normalizePastedCloneUrl(`https://bitbucket.org/workspace/repo/${page}`);
      expect.soft(cloneUrl, page).toBe("https://bitbucket.org/workspace/repo");
      expect.soft(getCloneDirectoryName(cloneUrl), page).toBe("repo");
    }
    expect(
      normalizePastedCloneUrl(
        "https://alice:example@bitbucket.org:8443/workspace/repo/?at=main#usage",
      ),
    ).toBe("https://alice:example@bitbucket.org:8443/workspace/repo");
    for (const repositoryUrl of [
      "https://bitbucket.org/workspace/downloads",
      "https://bitbucket.org/workspace/repo/",
      "https://bitbucket.org/workspace/repo/?transport=custom#usage",
      "https://bitbucket.org/workspace/repo.git#usage",
      "https://bitbucket.org/workspace/repo%2Egit#usage",
      "https://bitbucket.org/workspace/workspace#usage",
      "https://bitbucket.org/account/settings#usage",
      "https://bitbucket.org/%61ccount/settings#usage",
      "https://bitbucket.org/workspace/repo%2Fother#usage",
      "https://bitbucket.example.test/workspace/repo#usage",
      "https://bitbucket.org/workspace/repo/wiki",
      "https://bitbucket.org/workspace/workspace/pull-requests/",
      "https://bitbucket.example.test/scm/ops/pipelines",
      "https://bitbucket.example.test/git/scm/pipelines/repo",
    ]) {
      expect.soft(normalizePastedCloneUrl(repositoryUrl)).toBe(repositoryUrl);
    }
  });

  it.each([
    ["https://bitbucket.org/workspace/repo/get/main.zip", "https://bitbucket.org/workspace/repo"],
    [
      "https://alice:example@bitbucket.org:8443/workspace/repo/get/main.zip",
      "https://alice:example@bitbucket.org:8443/workspace/repo",
    ],
    [
      "https://bitbucket.org/workspace/repo/raw/main/README.md",
      "https://bitbucket.org/workspace/repo",
    ],
    [
      "https://bitbucket.org/workspace/repo/annotate/main/README.md",
      "https://bitbucket.org/workspace/repo",
    ],
    [
      "https://bitbucket.org/workspace/repo/history-node/main/README.md",
      "https://bitbucket.org/workspace/repo",
    ],
    [
      "https://bitbucket.org/workspace/repo/diff/README.md?diff1=abc&diff2=def",
      "https://bitbucket.org/workspace/repo",
    ],
    [
      "https://alice:example@bitbucket.org:8443/workspace/repo/raw/main/README.md",
      "https://alice:example@bitbucket.org:8443/workspace/repo",
    ],
  ])("normalizes a Bitbucket Cloud file page %s", (page, repository) => {
    expect(normalizePastedCloneUrl(page)).toBe(repository);
  });

  it.each([
    "https://bitbucket.org/Account/settings/raw/main",
    "https://bitbucket.org/%61ccount/settings/raw/main",
    "https://bitbucket.org/workspace/repo%2Fother/raw/main",
    "https://bitbucket.org/workspace/repo%20other/raw/main",
    "https://bitbucket.org/workspace/workspace/raw/main",
    "https://bitbucket.org/workspace/repo.git/raw/main",
    "https://bitbucket.org/workspace/repo/raw-extra",
    "https://bitbucket.example.test/workspace/repo/raw/main",
    "https://bitbucket.org/Account/settings/get/main.zip",
    "https://bitbucket.org/workspace/repo%2Fother/get/main.zip",
    "https://bitbucket.org/workspace/repo.git/get/main.zip",
    "https://bitbucket.org/workspace/repo/get-extra",
    "https://bitbucket.example.test/workspace/repo/get/main.zip",
  ])("does not claim unrelated Bitbucket file page %s", (url) => {
    expect(normalizePastedCloneUrl(url)).toBe(url);
  });

  it("clones the repository from any page of an Azure DevOps repository", () => {
    for (const repositoryUrl of [
      "https://dev.azure.com/org/My%20Project/_git/repo",
      "https://org.visualstudio.com/_git/repo",
    ]) {
      for (const page of ["?path=/README.md&version=GBmain", "/commits", "/pullrequest/12"]) {
        const cloneUrl = normalizePastedCloneUrl(`${repositoryUrl}${page}`);
        expect.soft(cloneUrl, page).toBe(repositoryUrl);
        expect.soft(getCloneDirectoryName(cloneUrl), page).toBe("repo");
      }
    }
    for (const cloneUrl of [
      "https://dev.azure.com/org/project/_git/_full/repo",
      "https://dev.azure.com/org/project/_git/_optimized/repo",
      // On an unrecognized host `_git` can be a plain folder.
      "https://code.example.test/team/_git/subgroup/pullrequest/12",
    ]) {
      expect.soft(normalizePastedCloneUrl(cloneUrl)).toBe(cloneUrl);
    }
    expect(
      normalizePastedCloneUrl("https://code.example.test/team/app/-/blob/main/_git/config"),
    ).toBe("https://code.example.test/team/app");
  });

  it("derives the clone folder name from any pasted clone URL", () => {
    expect(getCloneDirectoryName("https://github.com/owner/repo.git")).toBe("repo");
    expect(getCloneDirectoryName("https://github.com/owner/repo")).toBe("repo");
    expect(getCloneDirectoryName("https://github.com/owner/repo/")).toBe("repo");
    expect(getCloneDirectoryName("git@github.com:owner/repo.git")).toBe("repo");
    expect(getCloneDirectoryName("ssh://git@github.com:22/owner/repo.git")).toBe("repo");
    expect(getCloneDirectoryName("https://user@bitbucket.org/owner/repo.git")).toBe("repo");
    expect(getCloneDirectoryName("https://dev.azure.com/org/project/_git/repo")).toBe("repo");
    expect(getCloneDirectoryName("https://github.com/owner/repo.git?ref=main#readme")).toBe("repo");
    expect(getCloneDirectoryName("/srv/git/repo.git")).toBe("repo");
    expect(getCloneDirectoryName("C:\\src\\repo.git")).toBe("repo");
    expect(getCloneDirectoryName("git@github.com:repo.git")).toBe("repo");
    expect(getCloneDirectoryName("git@forge.example:team/spec#2026.git")).toBe("spec#2026");
    expect(getCloneDirectoryName("forge.example:team#1/spec.git")).toBe("spec");
    expect(getCloneDirectoryName("ssh://git@forge.example/team#1/spec#2026.git")).toBe("spec#2026");
    expect(
      getCloneDirectoryName("ssh://git@forge.example:2222/team#1/spec#2026.git?ref=main"),
    ).toBe("spec#2026");
    expect(getCloneDirectoryName("ssh://git@forge.example/repos#2026/..")).toBe("");
    expect(getCloneDirectoryName("ssh://git@forge.example/repos#2026/...git")).toBe("");
    expect(getCloneDirectoryPath("ssh://git@forge.example/repos#2026/..", true)).toBe("");
    expect(getCloneDirectoryName("  https://github.com/owner/repo.git  ")).toBe("repo");
    expect(getCloneDirectoryName("/srv/git/firmware#2.git")).toBe("firmware#2");
    expect(getCloneDirectoryName("~/git/what?.git")).toBe("what?");
    expect(getCloneDirectoryName("../firmware#2.git")).toBe("firmware#2");
    expect(getCloneDirectoryName("C:\\src\\firmware#2.git")).toBe("firmware#2");
    expect(getCloneDirectoryName("github.com:owner/repo.git?ref=main")).toBe("repo");
  });

  it("suggests a checkout name for its .git directory without escaping the clone base", () => {
    for (const address of [
      "/srv/app/.git",
      String.raw`C:\src\app\.git`,
      "file:///srv/app/.git",
      "ssh://git@host:2222/team/app/.git/",
      "git@host:team/app/.git",
      "https://host/team/app/.git?ref=x",
    ])
      expect(getCloneDirectoryName(address)).toBe("app");
    for (const address of ["/srv/123/.git", "git@host:123/.git"])
      expect(getCloneDirectoryName(address)).toBe("123");
    for (const address of [
      ".git",
      "https://host/.git",
      "~/.git",
      "/srv/~ /.git",
      "./.git",
      "../.git",
      "/srv/.. .git/.git",
      "/srv/. .git/.git",
      "/srv/.. .git",
      "/srv/. .git",
    ])
      expect(getCloneDirectoryName(address)).toBe("");
  });

  it("lays clone folders out like ghq only when asked, and only when the URL is safe", () => {
    const nativeGit = "git://git.kernel.org/pub/scm/git/git.git";
    expect(getCloneDirectoryPath(nativeGit, false)).toBe("git");
    expect(getCloneDirectoryPath(nativeGit, true)).toBe("git.kernel.org/pub/scm/git/git");
    expect(getCloneDirectoryPath("git://host.example/team#1/spec#2026.git?ref=main", true)).toBe(
      "host.example/team#1/spec#2026",
    );
    expect(getCloneDirectoryPath("git://user@host.example/team/repo.git", true)).toBe("repo");

    expect(getCloneDirectoryPath("git@github.com:owner/repo.git", false)).toBe("repo");
    expect(getCloneDirectoryPath("git@github.com:owner/repo.git", true)).toBe(
      "github.com/owner/repo",
    );
    expect(getCloneDirectoryPath("ssh://git@gitlab.com:2222/group/sub/repo.git", true)).toBe(
      "gitlab.com/group/sub/repo",
    );
    expect(getCloneDirectoryPath("https://github.com/owner/../../repo", true)).toBe("repo");
    expect(getCloneDirectoryPath("/srv/git/repo.git", true)).toBe("repo");
    expect(
      getCloneDirectoryPath(
        "git@ssh.dev.azure.com:v3/org/Project/My%20Repo",
        false,
        "Project/My Repo",
      ),
    ).toBe("My Repo");
    expect(
      getCloneDirectoryLeafName(
        "git@ssh.dev.azure.com:v3/org/Project/My%20Repo",
        true,
        "Project/My Repo",
      ),
    ).toBe("My%20Repo");
    expect(
      getCloneDestinationPath(
        "C:\\Users\\me\\ghq",
        getCloneDirectoryPath("git@github.com:owner/repo.git", true),
      ),
    ).toBe("C:\\Users\\me\\ghq\\github.com\\owner\\repo");
  });

  it("resolves a native-picker folder like an in-app clone selection", () => {
    const pick = (pickedPath: string, caseSensitive = true) =>
      getCloneDestinationForPickedFolder({
        pickedPath,
        cloneDirectoryName: "repo",
        caseSensitive,
      });

    expect(pick("/Users/me/code")).toBe("/Users/me/code/repo");
    expect(pick("/Users/me/code/")).toBe("/Users/me/code/repo");
    expect(pick("/Users/me/repo")).toBe("/Users/me/repo/");
    expect(pick("/Users/me/Repo")).toBe("/Users/me/Repo/repo");
    expect(pick("C:\\Projects\\Repo", false)).toBe("C:\\Projects\\Repo\\");
    expect(pick("C:\\Projects", false)).toBe("C:\\Projects\\repo");
    expect(pick("/")).toBe("/repo");
  });

  it("finds existing projects by normalized path in the target environment", () => {
    const env = EnvironmentId.make("env");
    const other = EnvironmentId.make("other");
    const projects: EnvironmentProject[] = [
      {
        environmentId: other,
        id: ProjectId.make("same-path-other-env"),
        title: "Other",
        workspaceRoot: "/repo",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        repositoryIdentity: null,
        defaultModelSelection: null,
        scripts: [],
      },
      {
        environmentId: env,
        id: ProjectId.make("project"),
        title: "Repo",
        workspaceRoot: "/repo/",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        repositoryIdentity: null,
        defaultModelSelection: null,
        scripts: [],
      },
    ];

    expect(findExistingAddProject({ projects, environmentId: env, path: "/repo" })?.id).toBe(
      "project",
    );
  });

  // Git for Windows reports its top-level with forward slashes, whatever the project path uses.
  it.each([
    ["C:/Users/dev/monorepo", "C:\\Users\\dev\\monorepo\\apps\\web", "apps/web"],
    ["c:/users/DEV/Monorepo", "C:\\Users\\dev\\monorepo\\Apps\\WebApp", "Apps/WebApp"],
    ["//SERVER/Share/Monorepo", "\\\\server\\share\\monorepo\\Apps\\Web", "Apps/Web"],
    ["//SERVER/Share/Monorepo", "//server/share/monorepo/Apps/Web", "Apps/Web"],
    ["/home/dev/monorepo", "/home/dev/monorepo/apps/web", "apps/web"],
    ["C:/Users/dev/monorepo", "C:\\Users\\dev\\monorepo", ""],
    ["C:/Users/dev/monorepo", "C:\\Users\\dev\\monorepo-other\\apps", ""],
    ["/home/dev/monorepo", "/home/dev/Monorepo/apps/web", ""],
  ])("projectSubdirectory(%j, %j) is %j", (repositoryRoot, workspaceRoot, expected) => {
    expect(projectSubdirectory(repositoryRoot, workspaceRoot)).toBe(expected);
  });
});

describe("resolveAddProjectEnvironment", () => {
  it("does not redirect an explicit unavailable environment to another environment", () => {
    const offline = {
      environmentId: EnvironmentId.make("environment-a"),
      connectionState: "offline" as const,
    };
    const connected = {
      environmentId: EnvironmentId.make("environment-b"),
      connectionState: "connected" as const,
    };
    expect(resolveAddProjectEnvironment([offline, connected], offline.environmentId)).toBeNull();
    expect(resolveAddProjectEnvironment([offline, connected], null)).toBe(connected);
  });
});
