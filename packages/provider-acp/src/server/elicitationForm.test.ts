import { assert, describe, it } from "@effect/vitest";

import { parseElicitationForm, withOptionalChoices } from "./elicitationForm.ts";

describe("parseElicitationForm", () => {
  it("asks each question once when a choice has a free-text companion field", () => {
    // OMP's ask dialog follows each choice `q<n>` with a free-text `q<n>__other` field.
    const ask = (question: string, header: string) => ({
      type: "string",
      title: question,
      description: header,
      oneOf: [
        { const: "Yes", title: "Yes" },
        { const: "No", title: "No" },
      ],
    });
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          q0: ask("Use Postgres for the new service?", "Database"),
          q0__other: { type: "string", title: "Other (type your own)" },
          q1: ask("Deploy to staging first?", "Deploy"),
          q1__other: { type: "string", title: "Other (type your own)" },
        },
      },
      "Answer 2 questions",
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map((question) =>
        [question.header, question.question].some((text) => text.endsWith("?")),
      ),
      [true, true],
    );
    assert.deepStrictEqual(form.content({ q0: "Yes", q1: "Only on Fridays" }), {
      q0: "Yes",
      q1__other: "Only on Fridays",
    });

    // A single-underscore `<id>_other` companion folds the same way.
    const singleUnderscore = parseElicitationForm(
      {
        type: "object",
        properties: {
          q0: ask("Use Postgres for the new service?", "Database"),
          q0_other: { type: "string", title: "Other" },
        },
      },
      "Answer 1 question",
    );
    assert(singleUnderscore !== undefined);
    assert.deepStrictEqual(
      singleUnderscore.questions.map((question) => question.id),
      ["q0"],
    );
    assert.deepStrictEqual(singleUnderscore.content({ q0: "Only on Fridays" }), {
      q0_other: "Only on Fridays",
    });

    // With allowOther, typed text still goes to the folded companion, not the choice.
    const allowOther = parseElicitationForm(
      {
        type: "object",
        properties: {
          framework: { type: "string", enum: ["react", "vue"] },
          framework_other: { type: "string" },
        },
      },
      "Pick a framework",
      { allowOther: true },
    );
    assert(allowOther !== undefined);
    assert.deepStrictEqual(allowOther.content({ framework: "svelte" }), {
      framework_other: "svelte",
    });

    // A multi-select answer can carry options and free text together, so both fields stay.
    const multi = parseElicitationForm(
      {
        type: "object",
        properties: {
          q0: { type: "array", title: "Databases?", items: { anyOf: [{ const: "Postgres" }] } },
          q0__other: { type: "string", title: "Other (type your own)" },
        },
      },
      "Databases?",
    );
    assert(multi !== undefined);
    assert.deepStrictEqual(
      multi.questions.map((question) => [question.id, question.required]),
      [
        ["q0", undefined],
        ["q0__other", false],
      ],
    );
    assert.deepStrictEqual(multi.content({ q0: ["Postgres"], q0__other: "SQLite" }), {
      q0: ["Postgres"],
      q0__other: "SQLite",
    });
  });

  it("keeps the form introduction on the first rendered field even if every field is described", () => {
    const message = "A draft has two settings. Review before changing.";
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          mode: {
            type: "string",
            title: "Which mode?",
            description: "Choose an option.",
            enum: ["fast", "slow"],
          },
          count: { type: "integer", title: "How many?", description: "Enter a count." },
        },
        required: ["mode", "count"],
      },
      message,
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map(({ id, header, question }) => [id, header, question]),
      [
        ["mode", "Which mode?", `Choose an option.\n\n${message}`],
        ["count", "How many?", "Enter a count."],
      ],
    );
    assert.deepStrictEqual(form.content({ mode: "fast", count: "3" }), { mode: "fast", count: 3 });
    assert.isUndefined(form.content({ mode: "custom", count: "3" }));
    assert.isUndefined(form.content({ mode: "fast", count: "" }));
  });

  it("uses each titled field as its own question, adds the intro once, and preserves folded companions", () => {
    const message = "Review these settings.";
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          choice_other: { type: "string" },
          choice: { type: "string", title: "Which option?", enum: ["yes", "no"] },
          detail: { type: "string", title: "Details", description: "Add details." },
          confirm: { type: "boolean", title: "Confirm?" },
        },
        required: ["confirm"],
      },
      message,
      { allowOther: true },
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map(({ id, header, question }) => [id, header, question]),
      [
        ["choice", "Question 1", `Which option?\n\n${message}`],
        ["detail", "Details", "Add details."],
        ["confirm", "Question 3", "Confirm?"],
      ],
    );
    assert.deepStrictEqual(form.content({ choice: "custom", detail: "notes", confirm: "false" }), {
      choice_other: "custom",
      detail: "notes",
      confirm: false,
    });
  });

  it("deduplicates an introduction already shown as title or description and keeps a single field unchanged", () => {
    const message = "Review this choice.";
    const schema = (title: string, description?: string) => ({
      type: "object",
      properties: {
        first: { type: "string", title, ...(description === undefined ? {} : { description }) },
        second: { type: "string", title: "Second" },
      },
    });
    const titleMatches = parseElicitationForm(schema(message), message);
    const descriptionMatches = parseElicitationForm(schema("First", message), message);
    assert(titleMatches !== undefined);
    assert(descriptionMatches !== undefined);
    assert.strictEqual(titleMatches.questions[0]?.question, message);
    assert.strictEqual(descriptionMatches.questions[0]?.question, message);
    const single = parseElicitationForm(
      {
        type: "object",
        properties: { first: { type: "string", title: "First", description: "Description" } },
      },
      message,
    );
    const singleTitle = parseElicitationForm(
      { type: "object", properties: { first: { type: "string", title: "First" } } },
      message,
    );
    assert(single !== undefined);
    assert(singleTitle !== undefined);
    assert.deepStrictEqual(
      [
        single.questions[0]?.header,
        single.questions[0]?.question,
        singleTitle.questions[0]?.header,
        singleTitle.questions[0]?.question,
      ],
      ["First", "Description", "First", message],
    );
  });

  it("requires a multi-select only for a required minimum and accepts none otherwise", () => {
    const items = { type: "string", enum: ["web", "mobile"] };
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          targets: { type: "array", minItems: 1, maxItems: 1, items },
          extras: { type: "array", items },
          platforms: { type: "array", minItems: 1, items },
          pair: { type: "array", minItems: 2, items },
        },
        required: ["targets", "pair"],
      },
      "Choose",
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map((question) => [question.id, question.required, question.minSelections]),
      [
        ["targets", true, undefined],
        ["extras", undefined, undefined],
        ["platforms", undefined, undefined],
        ["pair", true, 2],
      ],
    );
    assert.deepInclude(form.questions[0], { maxSelections: 1 });
    assert.isUndefined(form.content({ targets: ["web", "mobile"], pair: ["web", "mobile"] }));
    assert.isUndefined(form.content({ targets: ["web"], pair: ["web"] }));
    assert.deepStrictEqual(
      form.content({ targets: ["web"], extras: [], platforms: [], pair: ["web", "mobile"] }),
      { targets: ["web"], extras: [], pair: ["web", "mobile"] },
    );
  });

  it("marks optional number and integer fields as not required and omits blank answers", () => {
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          limit: { type: "integer" },
          ratio: { type: "number" },
          retries: { type: "integer" },
          threshold: { type: "number" },
        },
        required: ["retries", "threshold"],
      },
      "Configure limits",
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map((question) => [question.id, question.required]),
      [
        ["limit", false],
        ["ratio", false],
        ["retries", undefined],
        ["threshold", undefined],
      ],
    );
    assert.deepStrictEqual(form.content({ limit: "", ratio: "", retries: "3", threshold: "0.5" }), {
      retries: 3,
      threshold: 0.5,
    });
    assert.isUndefined(form.content({ limit: "", ratio: "", retries: "", threshold: "0.5" }));
  });

  it("refuses an integer answer that a JSON number would round", () => {
    const form = parseElicitationForm(
      {
        type: "object",
        properties: { limit: { type: "integer" }, id: { type: "integer" } },
        required: ["id"],
      },
      "Pick a record",
    );
    assert(form !== undefined);
    const sent = (id: string) => form.content({ id })?.id;

    assert.isUndefined(form.content({ id: "9007199254740993" }));
    assert.isUndefined(form.content({ id: "0x20000000000001" }));
    assert.isUndefined(form.content({ id: `1.${"0".repeat(400)}1` }));
    assert.isUndefined(form.content({ id: "1e-400" }));
    assert.deepStrictEqual(form.content({ limit: "-9007199254740993", id: "9007199254740992" }), {
      id: 9007199254740992,
    });

    assert.strictEqual(sent("-9007199254740992"), -9007199254740992);
    assert.strictEqual(sent("0x20000000000000"), 9007199254740992);
    assert.strictEqual(sent("12.50e1"), 125);
    assert.strictEqual(sent("1e23"), 1e23);
    assert.strictEqual(sent("-0.0"), -0);
    // Quadratic if trailing zeros are stripped with a backtracking /0+$/.
    assert.strictEqual(sent(`${"0".repeat(144_000)}1`), 1);
    assert.strictEqual(sent(`1${"0".repeat(144_000)}e-144000`), 1);
  });

  it("lets optional boolean and single-choice fields be skipped", () => {
    const form = parseElicitationForm(
      {
        type: "object",
        properties: {
          extras: { type: "boolean" },
          mode: { type: "string", enum: ["", "fast"] },
          confirm: { type: "boolean" },
          tier: { type: "string", enum: ["free", "pro"] },
        },
        required: ["confirm", "tier"],
      },
      "Configure run",
    );
    assert(form !== undefined);
    assert.deepStrictEqual(
      form.questions.map((question) => [question.id, question.required]),
      [
        ["extras", false],
        ["mode", false],
        ["confirm", undefined],
        ["tier", undefined],
      ],
    );
    assert.deepStrictEqual(form.content({ confirm: "true", tier: "pro" }), {
      confirm: true,
      tier: "pro",
    });
    assert.deepStrictEqual(
      form.content({ extras: "false", mode: "", confirm: "true", tier: "pro" }),
      { extras: false, mode: "", confirm: true, tier: "pro" },
    );
    assert.isUndefined(form.content({ extras: "true", tier: "pro" }));
  });
});

describe("withOptionalChoices", () => {
  const choice = (id: string) => ({
    id,
    header: id,
    question: id,
    options: [{ label: "Fast", description: "Fast", value: "fast" }],
  });
  const form = withOptionalChoices(
    {
      questions: [
        choice("mode"),
        choice("tier"),
        { ...choice("tags"), multiSelect: true },
        { ...choice("notes"), options: [] },
      ],
      respond: (answers) => ({ action: "accept", content: { answered: Object.keys(answers) } }),
    },
    {
      type: "object",
      properties: {
        mode: { type: "string" },
        tier: { type: "string" },
        tags: { type: "array" },
        notes: { type: "string" },
      },
      required: ["tier"],
    },
  );

  it("answers without a skipped choice and cancels without a required one", () => {
    assert.deepStrictEqual(form.respond({ tier: "fast" }), {
      action: "accept",
      content: { answered: ["tier"] },
    });
    assert.deepStrictEqual(form.respond({ mode: "fast" }), { action: "cancel" });
  });
});
