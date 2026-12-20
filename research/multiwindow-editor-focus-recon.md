# Link Dictate Co — multi-window editor-focus recon (read-only)

Date: 2026-12-20. Repo: `/Users/caffae/Local-Projects-2026/Link-Dictate-Co` (main @ 5a29d9c). No source edited; this scratch artifact only. All refs repo-relative.

**Bug under investigation:** working in an editor in one Obsidian window, then clicking the plugin's links pane (which lives in a pop-out window) makes the pane instantly show the links of "the editor in the window the pane is in" instead of the editor the user last worked in. Desired: track editor across editor pane/window switches, but never switch when focus lands on the plugin pane (or any non-editor view).

---

## 1. How the displayed "current editor" is determined

- `LinkDictateCoView.refresh()` — `src/view.ts:232-384`:
  - `src/view.ts:237` — `const activeFile = this.app.workspace.getActiveFile();`
  - `src/view.ts:239` — `currentPath = activeFile?.path ?? ''`
  - Everything downstream derives from `currentPath`: current-note counts/links (`view.ts:263-279`), same-folder set (`view.ts:247,254-260`), Link Colorer `sourcePath` page-registry probe (`view.ts:242`), position-sort offsets (`view.ts:250-252`), data-ready demand set (`view.ts:309-323`).
- **The display is driven by the live global `getActiveFile()`, NOT by `EditorFocusTracker`.** The tracker exists but nothing in the display path reads it (grep: `getActiveFile` appears exactly once in src, `view.ts:237`; no `activeEditor`, no `getActiveViewOfType`, no `getMostRecentLeaf` anywhere in src).
- `EditorFocusTracker` (`src/editor-focus.ts`) remembers the last markdown view for refocus/insert only (`view.ts:565`, `view.ts:573`).
- Result: **display source (global active file) and insert target (tracked editor) are two different notions of "current editor"** and they diverge across windows.

Obsidian semantics (bundled typings `node_modules/obsidian/obsidian.d.ts`): `getActiveFile(): TFile | null` (`:10954`); `workspace.activeEditor: MarkdownFileInfo | null` exists (`:10731`); `active-editor-change` is **not declared** in the bundled typings (runtime has it in newer Obsidian; plugin already uses `declare module 'obsidian'` augmentation for custom events — `plugin.ts:23-27`). With pop-out windows, `getActiveFile()` resolves against the most recently **focused window** — clicking the plugin pane in window B makes B the focused window, so `getActiveFile()` returns B's last-active markdown file, even though the user last typed in window A.

## 2. Workspace events registered (`src/plugin.ts` `onload`, lines 62-86)

| Event | Lines | Handler behavior |
|---|---|---|
| `metadataCache 'resolved'` | 62-64 | `debouncedRefresh()` → 2 s debounce (`plugin.ts:29,100-108`) → `refreshView()` |
| `metadataCache 'changed'` | 65-67 | same debounce |
| `active-leaf-change` #1 | 68-76 | reads `leaf.view.getViewType()`; if `shouldRefreshForLeafChange(vt)` → `refreshView(true)` |
| `active-leaf-change` #2 | 77-79 | `editorFocus.tryTrack(leaf)` |
| `link-colorer:recolor` | 81-83 | `refreshView()` |
| `css-change` | 84-86 | `refreshView()` |

- `shouldRefreshForLeafChange` — `src/refresh-guard.ts:3-6`: `activeViewType !== 'link-dictate-co'`. **True for every non-plugin view type, editor or not** (file-explorer, graph, empty, …).
- `refreshView(currentOnly)` — `plugin.ts:110-118`: loops ALL leaves of the plugin view type and calls `view.refresh(currentOnly)` — every panel (any window) repaints from the same global `getActiveFile()`.
- No `active-editor-change`, no `layout-change`, no per-window (`workspace.on('active-leaf-change')` is global/cross-window).

## 3. Editor identity & multi-window factors

- Tracked identity: the duck-typed `MarkdownView` instance itself `{ editor: { focus, replaceSelection? } }` stored in `EditorFocusTracker.lastView` (`editor-focus.ts:9`). Not a leaf id, not a file path; `view.file` is not captured (would need duck-typing to get a path for display).
- Track gate (`editor-focus.ts:11-20`): only when `getViewType() === 'markdown'` and `editor.focus` exists. **Clicking the plugin's own pane therefore never overwrites the tracker** (its view type is `link-dictate-co`) — the tracker already implements "remember last genuinely focused editor". The display path does not.
- Multi-window: nothing in src touches `app.workspace.activeEditor`, `getActiveViewOfType`, window APIs, or per-window leaf lists. The plugin assumes ONE global active file.

## 4. research/pane-gating-recon.md contents (2026-12-08)

Covers: auto-open path (`pollState`, `noteHandyState`, `PanelOpenDecider`, `shouldOpenPanel`), `showPanelSilently`/`createSilentLeaf`/`ensureSideLeaf` (typings `:10928`, `@since 1.7.2`), `revealLeaf` semantics (uncollapses dock; never activates, never blurs — typings `:10986-10992`), dock-collapse ≠ leaf unload (§3, inference flagged), header DOM pattern, `openOnRecording` settings/tests, build/test commands (`bun test`; build = `tsc -noEmit` + esbuild → repo-root `main.js`), `sendToNovelVault.sh` deploy.

**Stale sections:** §6 (`drainPendingLinks`, pending-queue, amber dots) describes machinery deleted in 2ede8c3 (2026-12-15) — grep confirms zero matches for `drainPendingLinks|pendingLinks` in the repo now. §1 line refs predate the current `plugin.ts` (219 lines vs the doc's 204-256 refs).

**Not covered by that doc:** multi-window behavior, `getActiveFile()` semantics, which editor's links are displayed. Its "pane-gating" was about auto-open focus-steal/pane-cascade, not editor tracking. Relevant carry-over constraint (§8): never activate/refocus on the open path; plugin owns transition memory (no per-view-instance state).

## 5. Insert path (`src/insert-result.ts` + `view.ts`)

- `applyInsertResult` (`insert-result.ts:11-29`): `ok` → `flow.sent` (green dot); `not_recording` → `flow.insertLocal(token)`; `unauthorized`/`buffer_full`/`error` → notices; default → `error`.
- `view.ts:562-566` (`handleInsert`): calls `this.plugin.editorFocus.refocus()` **before** the Handy POST so injected keystrokes land in the editor, then `await handyClient().insert(token)`.
- `view.ts:573`: `insertLocal` → `plugin.editorFocus.insertAtCursor(t)` → `editor-focus.ts:36-47`: focus + `replaceSelection` on the **tracked** editor, guarded (false when nothing tracked / focus-only editor / throws → `'no_editor'` notice, `view.ts:575-577`).
- **Verdict: insert uses the TRACKED editor (last genuinely focused markdown view), not the active-at-insert-time editor.** Only display uses the global active file — the inconsistency is display-side.

## 6. Pinned behaviors — `tests/editor-focus.test.ts`

- tracks a markdown-shaped leaf (`:25-30`); ignores non-markdown views (`:32-36`); ignores leaves without editor (`:38-42`); latest-wins overwrite (`:44-61`); null-safe `tryTrack` (`:63-67`); `refocus` false when nothing tracked (`:69-72`) or when focus throws (`:74-82`); `insertAtCursor` focuses then `replaceSelection` (`:84-101`), false when nothing tracked (`:103-106`), false for focus-only editor (`:108-112`), no-throw-on-replaceSelection-throw (`:114-129`).
- NOT pinned: file-path capture, multi-window scenarios, tracker↔display consistency, tracker surviving plugin-pane focus (implicitly pinned via "ignores non-markdown views").
- Related: `tests/refresh-guard.test.ts` pins guard returns false only for the plugin view type; true for markdown/null/undefined/other (`:7-32`).

## 7. BLUEPRINT.md points relevant to view/tracking

- `BLUEPRINT.md:44` — editor-focus duck-types + remembers last active markdown editor via `active-leaf-change`; refocus is insert-path only.
- `BLUEPRINT.md:46` + `:22` — refresh-guard skips refresh when the plugin's own view activates (0.6.2 first-click fix: synchronous DOM rebuild swallowed the row click).
- `BLUEPRINT.md:17` + `:87` — auto-open history: `revealLeaf` never activates/never refocuses; `PanelOpenDecider` owns transition memory plugin-side (no per-view-instance state).
- `BLUEPRINT.md:24` + `:63` — data-ready gate defers renders until metadata resolves; empty currentPath = "no active file", not vault root.
- `BLUEPRINT.md:21` + `:55` — idle-click local insert targets the last-typed editor (2ede8c3).
- **No mention of multi-window/pop-out editor tracking anywhere** — the capability doesn't exist yet.

---

## Root-cause ranking

### #1 — Display derives from live global `workspace.getActiveFile()` (`src/view.ts:237`) [PRIMARY]

Panel content is a pure function of `getActiveFile()` at refresh time. Clicking the plugin pane in pop-out window B makes B the focused window, so `getActiveFile()` flips to B's last-active markdown file — "the editor in the window the pane is in". The click itself is guard-skipped (plugin leaf ⇒ `shouldRefreshForLeafChange` false, `plugin.ts:73`), but the very next refresh of any origin repaints the wrong file:
- metadataCache `changed`/`resolved` → debounced ≤ 2 s (`plugin.ts:62-67,100-108`) — fires constantly during normal editing, so the switch reads as "instant";
- `link-colorer:recolor` / `css-change` (`plugin.ts:81-86`);
- any later `active-leaf-change` with a non-plugin view type.

Fix direction: make the display read the tracked editor's file (capture `view.file`/path in `EditorFocusTracker`; `refresh()` uses tracked path, falling back to `getActiveFile()` when nothing tracked). This also aligns display with the insert path, which already uses the tracker.

### #2 — Guard passes ALL non-plugin view types (`src/refresh-guard.ts:6`)

`shouldRefreshForLeafChange` returns true for file-explorer, graph, empty, etc. Clicking ANY non-editor pane in window B triggers `refreshView(true)` → repaint with B's active file. The requested behavior ("do NOT switch when focus lands on any non-editor view") is violated at this layer too; fixing only #1's file source still leaves spurious refreshes (harmless once the source is the tracked editor, but worth gating: refresh on `active-leaf-change` only for markdown leaves).

### #3 — Global `active-leaf-change` + window-scoped active file [ARCHITECTURAL]

`active-leaf-change` is cross-window, `getActiveFile()` is per-focused-window, and `refreshView` repaints every panel leaf from that one global value. No code distinguishes "the pane's window" from "the editor's window" (`plugin.ts:69-79`, `view.ts:237`). A window-aware fix would need per-window active-file resolution (`leaf.view.file` per window or `app.workspace.activeEditor`), but the tracker-based approach (#1) subsumes it for this plugin's single-pane-per-recording model.

### Supporting evidence for #1 over alternatives
- Tracker never overwrites on plugin-pane focus (`editor-focus.ts:15-18`) — so the bug can't be tracker corruption; it's that display ignores the tracker entirely.
- Insert path works across the same scenario (tracked editor), which matches the user's report that inserts land correctly while only the pane content flips.
- No `active-editor-change`/`layout-change` handlers exist that could cause an alternative switch path.

## Test-count note

`bun test` currently: per BLUEPRINT.md:24 "249 bun tests pass" (2026-12-15 entry); pane-gating-recon.md's "202" (line 5) is stale relative to the insert-path commits.
