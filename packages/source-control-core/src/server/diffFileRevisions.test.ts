import { assert, describe, it } from "@effect/vitest";

import {
  diffFileSection,
  parseDiffFilePaths,
  parseDiffFileRevisions,
  truncateLongDiffLines,
} from "./diffFileRevisions.ts";

function patchOf(...lines: ReadonlyArray<string>): string {
  return `${lines.join("\n")}\n`;
}

describe("truncateLongDiffLines", () => {
  it.each(["\n"])("keeps emoji whole and counts omitted content with %j", (ending) => {
    const header = patchOf("diff --git a/a.txt b/a.txt", "@@ -1,3 +1,3 @@");
    const lines = ["+", "-", " "].map((prefix) => `${prefix}${"a".repeat(999)}😀z${ending}`);
    const truncated = truncateLongDiffLines(header + lines.join(""), 1000);

    assert.isTrue(truncated.isWellFormed());
    assert.strictEqual(
      truncated,
      header +
        ["+", "-", " "]
          .map((prefix) => `${prefix}${"a".repeat(999)} …[3 more characters]${ending}`)
          .join(""),
    );
  });

  it("returns a patch whose lines all fit unchanged and still cuts a long last line", () => {
    const fits = patchOf("diff --git a/a.txt b/a.txt", "@@ -1,2 +1,2 @@", `+${"a".repeat(15)}`);
    assert.strictEqual(truncateLongDiffLines(fits, 15), fits);

    const truncated = truncateLongDiffLines(`${fits}-${"b".repeat(17)}`, 15);
    assert.strictEqual(truncated, `${fits}-${"b".repeat(15)} …[2 more characters]`);
  });
});

describe("parseDiffFileRevisions", () => {
  it("reads the head id of a changed file off its index line", () => {
    const revisions = parseDiffFileRevisions(
      patchOf(
        "diff --git a/src/a.ts b/src/a.ts",
        "index 7f2aa0ab6..b4a2a7c9a 100644",
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -1 +1 @@",
        "-a",
        "+b",
      ),
    );

    assert.deepStrictEqual([...revisions], [["src/a.ts", "b4a2a7c9a"]]);
  });

  it("names a deletion by the path it had, which is the one still on screen", () => {
    const revisions = parseDiffFileRevisions(
      patchOf(
        "diff --git a/gone.ts b/gone.ts",
        "deleted file mode 100644",
        "index 1111111..0000000",
        "--- a/gone.ts",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-x",
      ),
    );

    assert.deepStrictEqual([...revisions], [["gone.ts", "0000000"]]);
  });

  it("names a rename by where it moved to", () => {
    const revisions = parseDiffFileRevisions(
      patchOf(
        "diff --git a/old.ts b/new.ts",
        "similarity index 90%",
        "rename from old.ts",
        "rename to new.ts",
        "index 2222222..3333333 100644",
        "--- a/old.ts",
        "+++ b/new.ts",
        "@@ -1 +1 @@",
        "-a",
        "+b",
      ),
    );

    assert.deepStrictEqual([...revisions], [["new.ts", "3333333"]]);
  });

  it("rejoins the octal bytes git writes for a name outside ASCII", () => {
    const revisions = parseDiffFileRevisions(
      patchOf(
        'diff --git "a/caf\\303\\251/r\\303\\251sum\\303\\251.ts" "b/caf\\303\\251/r\\303\\251sum\\303\\251.ts"',
        "index 6666666..7777777 100644",
        "@@ -1 +1 @@",
      ),
    );

    assert.deepStrictEqual([...revisions], [["café/résumé.ts", "7777777"]]);
  });

  it("drops the tab git ends a name holding a space with", () => {
    const revisions = parseDiffFileRevisions(
      patchOf(
        "diff --git a/with space.txt b/with space.txt",
        "index 1111111..6178079 100644",
        "--- a/with space.txt\t",
        "+++ b/with space.txt\t",
        "@@ -1 +1 @@",
        "-a",
        "+b",
      ),
    );

    assert.deepStrictEqual([...revisions], [["with space.txt", "6178079"]]);
  });

  it("keeps revisions and paths across huge hunks and files without hunks", () => {
    const binary = patchOf(
      "diff --git a/image.bin b/image.bin",
      "index 1111111..2222222 100644",
      "GIT binary patch",
      "literal 1",
      "IcmZPo000310RR91",
    );
    const large = patchOf(
      "diff --git a/with space.txt b/with space.txt",
      "index 3333333..4444444 100644",
      "--- a/with space.txt\t",
      "+++ b/with space.txt\t",
      "@@ -1 +1,2 @@",
      "--- a/not/a/real/path",
      `+${"x".repeat(1024 * 1024)}`,
      "+diff --git a/not/a/real/file b/not/a/real/file",
      "@@ -20 +21 @@",
      "-index 5555555..6666666",
      "+++ b/not/a/real/path",
    );
    const modeOnly = patchOf(
      "diff --git a/script.sh b/script.sh",
      "old mode 100644",
      "new mode 100755",
    );
    const removed = patchOf(
      "diff --git a/gone.md b/gone.md",
      "deleted file mode 100644",
      "index 7777777..0000000",
      "--- a/gone.md",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-gone",
    );
    const patch = binary + large + modeOnly + removed;
    assert.deepStrictEqual(
      [...parseDiffFileRevisions(patch)],
      [
        ["image.bin", "2222222"],
        ["with space.txt", "4444444"],
        ["gone.md", "0000000"],
      ],
    );
    assert.deepStrictEqual(parseDiffFilePaths(patch), [
      { oldPath: "image.bin", newPath: "image.bin" },
      { oldPath: "with space.txt", newPath: "with space.txt" },
      { oldPath: "script.sh", newPath: "script.sh" },
      { oldPath: "gone.md", newPath: null },
    ]);
    assert.strictEqual(diffFileSection(patch, "with space.txt"), large);
    assert.strictEqual(diffFileSection(patch, "gone.md"), removed);
  });
});

describe("parseDiffFilePaths", () => {
  it("names both sides of each file, with no side for an added or deleted one", () => {
    const paths = parseDiffFilePaths(
      [
        "diff --git a/src/a.ts b/src/a.ts",
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -1 +1 @@",
        "--- a/not/a/header.ts",
        "@@ -20 +20 @@",
        "+++ b/not/a/header.ts",
        "diff --git a/added.md b/added.md",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/added.md",
        "diff --git a/gone.md b/gone.md",
        "deleted file mode 100644",
        "--- a/gone.md",
        "+++ /dev/null",
        'diff --git "a/tab\\tname" b/moved.ts',
        'rename from "tab\\tname"',
        "rename to moved.ts",
        "",
      ].join("\n"),
    );

    assert.deepStrictEqual(paths, [
      { oldPath: "src/a.ts", newPath: "src/a.ts" },
      { oldPath: null, newPath: "added.md" },
      { oldPath: "gone.md", newPath: null },
      { oldPath: "tab\tname", newPath: "moved.ts" },
    ]);
  });
});

describe("diffFileSection", () => {
  it("picks a file by where it ends up, so a swapped rename is not read as its partner", () => {
    const aToB = patchOf("diff --git a/a.ts b/b.ts", "rename from a.ts", "rename to b.ts");
    const bToA = patchOf("diff --git a/b.ts b/a.ts", "rename from b.ts", "rename to a.ts");
    const gone = patchOf(
      "diff --git a/gone.ts b/gone.ts",
      "deleted file mode 100644",
      "--- a/gone.ts",
      "+++ /dev/null",
    );
    const patch = `${aToB}${bToA}${gone}`;
    assert.strictEqual(diffFileSection(patch, "a.ts"), bToA);
    assert.strictEqual(diffFileSection(patch, "gone.ts"), gone);
  });
});
