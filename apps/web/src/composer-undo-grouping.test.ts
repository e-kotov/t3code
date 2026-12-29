import { getSchema, Node } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vite-plus/test";

import {
  COMPOSER_UNDO_GROUP_DELAY,
  type ComposerChangeKind,
  groupUndoByChangeKind,
  markAsClipboardEdit,
  markAsCompositionReplace,
} from "@t3tools/client-runtime/composer-editor/undo-grouping";

const Citation = Node.create({
  name: "citation",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ id: { default: null } }),
});
const schema = getSchema([StarterKit, Citation]);

function composer(text = "") {
  let clock = 0;
  let previous: ComposerChangeKind | null = null;
  let state = EditorState.create({
    schema,
    doc: schema.node("doc", null, [
      schema.node("paragraph", null, text ? [schema.text(text)] : []),
    ]),
    plugins: [history({ newGroupDelay: COMPOSER_UNDO_GROUP_DELAY })],
  });
  const dispatch = (tr: Transaction) => {
    tr.setTime(clock);
    previous = groupUndoByChangeKind(tr, previous);
    state = state.apply(tr);
  };
  dispatch(state.tr.setSelection(TextSelection.atEnd(state.doc)));
  const api = {
    text: () => state.doc.textContent,
    doc: () => state.doc.toJSON(),
    selection: () => [state.selection.from, state.selection.to],
    select: (from: number, to: number) => {
      clock += 80;
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
      return api;
    },
    insertCitation: (id: string) => {
      clock += 80;
      dispatch(state.tr.replaceSelectionWith(schema.node("citation", { id })));
      return api;
    },
    composeReplacement: (s: string) => {
      const start = state.selection.from;
      clock += 80;
      dispatch(markAsCompositionReplace(state.tr.insertText(s.slice(0, 1))));
      for (let i = 2; i <= s.length; i += 1) {
        clock += 80;
        dispatch(
          state.tr.insertText(s.slice(0, i), start, start + i - 1).setMeta("composition", 1),
        );
      }
      return api;
    },
    wait: (ms: number) => ((clock += ms), api),
    type: (s: string, gap = 80) => {
      for (const ch of s) {
        clock += gap;
        dispatch(state.tr.insertText(ch));
      }
      return api;
    },
    backspace: (n: number) => {
      for (let i = 0; i < n; i += 1) {
        clock += 80;
        const at = state.selection.from;
        dispatch(state.tr.delete(at - 1, at));
      }
      return api;
    },
    // The custom paste path bypasses ProseMirror's clipboard tagging.
    paste: (s: string) => {
      clock += 80;
      dispatch(markAsClipboardEdit(state.tr.insertText(s), "paste"));
      return api;
    },
    cut: (n: number) => {
      clock += 80;
      const at = state.selection.from;
      dispatch(markAsClipboardEdit(state.tr.delete(at - n, at), "cut"));
      return api;
    },
    rewrite: (next: string) => {
      clock += 80;
      dispatch(
        state.tr.replaceWith(
          0,
          state.doc.content.size,
          schema.node("paragraph", null, [schema.text(next)]),
        ),
      );
      dispatch(state.tr.setSelection(TextSelection.atEnd(state.doc)));
      return api;
    },
    compose: (s: string) => {
      const start = state.selection.from;
      for (let i = 1; i <= s.length; i += 1) {
        clock += 80;
        dispatch(
          state.tr.insertText(s.slice(0, i), start, start + i - 1).setMeta("composition", 1),
        );
      }
      return api;
    },
    surround: (from: number, to: number, open: string, close: string) => {
      clock += 80;
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
      clock += 80;
      const tr = state.tr.insertText(close, to).insertText(open, from);
      tr.setSelection(TextSelection.create(tr.doc, from + open.length, to + open.length));
      dispatch(tr);
      return api;
    },
    moveTo: (pos: number) => {
      clock += 80;
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos)));
      return api;
    },
    undo: () => (undo(state, dispatch), api),
    redo: () => (redo(state, dispatch), api),
  };
  return api;
}

describe("composer undo grouping", () => {
  it("starts a new step when typing turns into deleting, and back", () => {
    const editor = composer().type("hello world").backspace(5).type("there");
    expect(editor.text()).toBe("hello there");
    expect(editor.undo().text()).toBe("hello ");
    expect(editor.undo().text()).toBe("hello world");
    expect(editor.undo().text()).toBe("");
  });

  it("gives a paste its own step", () => {
    const editor = composer().type("see ").paste("pasted text").type(" ok");
    expect(editor.undo().text()).toBe("see pasted text");
    expect(editor.undo().text()).toBe("see ");
  });
});

describe("typed selection replacements", () => {
  it("undoes a replacement and adjacent typing together, restoring text and selection", () => {
    const editor = composer("hello world").select(7, 12).type("there");
    expect(editor.text()).toBe("hello there");
    expect(editor.undo().text()).toBe("hello world");
    expect(editor.selection()).toEqual([7, 12]);
    expect(editor.redo().text()).toBe("hello there");
  });

  it("keeps earlier typing in a separate undo group", () => {
    const editor = composer().type("hello world").select(7, 12).type("there");
    expect(editor.undo().text()).toBe("hello world");
    expect(editor.undo().text()).toBe("");
  });

  it("restores a citation atom and surrounding text on undo", () => {
    const editor = composer("before ").insertCitation("citation-1").type(" after");
    const original = editor.doc();
    editor.select(8, 15).type("notes");
    expect(editor.undo().doc()).toEqual(original);
    expect(editor.selection()).toEqual([8, 15]);
    expect(editor.redo().text()).toBe("before notes");
  });

  it("keeps clipboard replacement and adjacent typing separate", () => {
    const editor = composer("hello world").select(7, 12).paste("there").type("!");
    expect(editor.undo().text()).toBe("hello there");
    expect(editor.undo().text()).toBe("hello world");
  });

  it("keeps IME replacement together and separate from earlier typing", () => {
    const editor = composer().type("hello world").select(7, 12).composeReplacement("你好");
    expect(editor.text()).toBe("hello 你好");
    expect(editor.undo().text()).toBe("hello world");
    expect(editor.selection()).toEqual([7, 12]);
    expect(editor.undo().text()).toBe("");
  });
});
