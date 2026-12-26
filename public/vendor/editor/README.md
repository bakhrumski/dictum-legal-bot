# Editor bundle (vendored)

`editor-3.31.4.js` is TipTap 3.31.4 (ProseMirror) built once with esbuild
0.25.10 from `entry.js` (IIFE, `window.JAIEditorKit`). The app has no bundler,
so the build is committed here. Since D3 it carries the live co-editing; since U5a (`?b=4`) sub / superscript, line
spacing, indent, page break and the page's own highlights (decorations: find
results, the place a card points to)
(Yjs, TipTap Collaboration and caret, and `LiveDoc`, the client of
`src/editor/live.js`); the server uses the same yjs / y-protocols / lib0. Every package in it is MIT; `LICENSES.txt`
lists them with versions (license texts are kept at the end of the bundle).

Since S3 (`?b=5`, 2026-12-22) it also shows a proposed change in the text (`setPreview`: old words struck through, new
words after them, optional ✓ / ✕ that fire a `jai-preview` event on the editor's element) - decorations only.

Since S4 (`?b=6`, 2026-12-22) it also draws the space between A4 sheets (`setPageGaps`, a decoration list that
`public/app/editor-pages.js` measures and sends). Built from the same folder and overrides as b=5: rebuilding the
b=5 `entry.js` there gives a byte-identical copy of the b=5 bundle, so b=6 differs only by the new code.

The b=5 build pins the ProseMirror packages to the versions in `LICENSES.txt` with npm `overrides` (without them npm
takes newer patch versions). The output is not byte-identical to the earlier build (esbuild names differ), so it was
checked by behaviour instead: the same edits on the old and the new bundle in jsdom give the same HTML and highlights.

The overrides (put them in the build folder's package.json before `npm install`):

```json
"overrides": {
  "isomorphic.js": "0.2.5",
  "linkifyjs": "4.4.0",
  "orderedmap": "2.1.1",
  "prosemirror-changeset": "2.4.5",
  "prosemirror-commands": "1.7.2",
  "prosemirror-dropcursor": "1.8.4",
  "prosemirror-gapcursor": "1.4.1",
  "prosemirror-history": "1.5.1",
  "prosemirror-inputrules": "1.5.1",
  "prosemirror-keymap": "1.2.3",
  "prosemirror-model": "1.25.12",
  "prosemirror-schema-list": "1.6.0",
  "prosemirror-state": "1.4.4",
  "prosemirror-tables": "1.8.5",
  "prosemirror-transform": "1.12.4",
  "prosemirror-view": "1.42.8",
  "rope-sequence": "1.3.4",
  "w3c-keyname": "2.2.8"
}
```

Rebuild (a new version needs the same check of every package's license):

```bash
npm install @tiptap/core@3.31.4 @tiptap/pm@3.31.4 @tiptap/starter-kit@3.31.4 \
  @tiptap/extension-text-align@3.31.4 @tiptap/extension-text-style@3.31.4 \
  @tiptap/extension-highlight@3.31.4 @tiptap/extension-table@3.31.4 \
  @tiptap/extensions@3.31.4 @tiptap/extension-collaboration@3.31.4 \
  @tiptap/extension-collaboration-caret@3.31.4 @tiptap/y-tiptap@3.0.10 \
  @tiptap/extension-subscript@3.31.4 @tiptap/extension-superscript@3.31.4 \
  yjs@13.6.33 y-protocols@1.0.7 lib0@0.2.119 esbuild@0.25.10
npx esbuild entry.js --bundle --minify --format=iife --target=es2019 \
  --legal-comments=eof --outfile=editor-3.31.4.js
```

Design: `docs/design/hujjat-muharriri.md`.
