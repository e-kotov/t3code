import { assert, it } from "@effect/vitest";

import {
  parseSourceControlOwnerRef,
  repositoryPathFromRemoteUrl,
  sourceBranch,
  transportSafeSourceControlErrorValue,
} from "./SourceControlProvider.ts";

it("keeps Unicode whitespace in exact branch selectors without changing owner parsing", () => {
  assert.deepStrictEqual(parseSourceControlOwnerRef("  acme:feature\u00a0  "), {
    owner: "acme",
    refName: "feature\u00a0",
  });
  assert.strictEqual(sourceBranch({ headSelector: "\u3000feature\u00a0" }), "\u3000feature\u00a0");
  assert.strictEqual(sourceBranch({ headSelector: "  acme:feature\u2028  " }), "feature\u2028");
  assert.strictEqual(parseSourceControlOwnerRef("bad/owner:feature"), undefined);
  assert.strictEqual(parseSourceControlOwnerRef("acme:feature\nother"), undefined);
});

it("removes URL credentials, query parameters, and fragments from error transport values", () => {
  assert.strictEqual(
    transportSafeSourceControlErrorValue(
      "https://user:secret@example.test/org/repo/pull/42?token=secret#discussion",
    ),
    "https://example.test/org/repo/pull/42",
  );
});

it.each([
  ["git@github.com:T3Tools/t3code.git", "T3Tools/t3code"],
  ["git@[2001:db8::1]:Team/Repo.git", "Team/Repo"],
  ["[git@2001:db8::1]:Team/Repo.git", "Team/Repo"],
  ["gitlab.com:T3Tools/platform/t3code", "T3Tools/platform/t3code"],
  ["https://github.com/T3Tools/t3code.git", "T3Tools/t3code"],
  ["https://dev.azure.com/Acme/My Project/_git/My Repo", "Acme/My Project/_git/My Repo"],
  ["ssh://git@git.example.test/Team Repos/My App.git", "Team Repos/My App"],
  ["ssh://git@git.example.test/team#1/spec#2026.git", "team#1/spec#2026"],
  ["git://git.example.test/team#1/spec#2026.git", "team#1/spec#2026"],
  ["git://git.example.test:9418/team%231/spec%232026.git", "team%231/spec%232026"],
  ["git://[2001:db8::1]:9418/team/spec#2026.git", "team/spec#2026"],
  ["git://git.example.test/team/spec%2Fname#2026.git", "team/spec%2Fname#2026"],
  ["git://git.example.test/team/spec#2026.git?view=compact#section", "team/spec#2026"],
  ["git://git.example.test/team/spec.git?view=#section", "team/spec"],
  ["https://git.example.test/team/spec.git#section", "team/spec"],
  ["git://git.example.test#other/team/spec.git", null],
  ["git://user@git.example.test/team/spec#name.git", null],
  ["git://user:dummy@git.example.test/team/spec#name.git", null],
  ["git://git%2fother.example.test/team/spec#name.git", null],
  ["git://git%5cother.example.test/team/spec#name.git", null],
  ["git://git%40other.example.test/team/spec#name.git", null],
  ["git://git%23other.example.test/team/spec#name.git", null],
  ["git://git\\other.example.test/team/spec#name.git", null],
  ["git://git.example.test:abc/team/spec#name.git", null],
  ["git://git.example.test:65536/team/spec#name.git", null],
  ["git://git.example.test:0/team/spec#name.git", null],
  ["git://[2001:db8:::1]/team/spec#name.git", null],
  ["git://[2001:db8::1/team/spec#name.git", null],
  ["git://git..example.test/team/spec#name.git", null],
  ["git://999.999.999.999/team/spec#name.git", null],
  ["git://git.\texample.test/team/spec#name.git", null],
  ["git:///team/spec#name.git", null],
  ["https://dev azure.com/Acme/Repo", null],
  ["https://dev.azure.com/Acme/My\tProject/_git/My Repo", null],
  ["https://dev.azure.com/Acme/ /My Repo", null],
  ["C:/repos/t3code", null],
  ["file:///tmp/T3Tools/t3code.git", null],
])("reads the repository path of %s", (remoteUrl, expected) => {
  assert.strictEqual(repositoryPathFromRemoteUrl(remoteUrl), expected);
});
