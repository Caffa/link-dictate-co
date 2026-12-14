<!--
Blueprint conventions:
- status is one of: active | paused | done | shelved
- Log entries are newest-first, one per work session.
- Agents edit this file; the gallery page is generated from it — never edit the HTML.
-->
---
title: Link Dictate Co
one_liner: Obsidian sidebar plugin that inserts vault links into the Handy voice dictation app over a loopback HTTP API.
status: active
updated: 2026-12-14
discord_channel: https://discord.com/channels/1486966847810043924/1571844263661277194
---

## Where it stands

- The panel auto-opens when Handy starts recording (`openOnRecording` setting, default true, "Open panel when recording starts" toggle in the settings tab), and that feature was runtime-verified by the user on 2026-12-07 and failed two ways — when recording started it (a) violently pulled keyboard focus from the pane the user was clicking on the right side and (b) opened many panel panes instead of one. Both fixed on main (2d72836 + 75a7d30): root cause, verified from code, bundled typings, and the decompiled installed Obsidian 1.15.1 runtime, was that `activateView()` used `workspace.getRightLeaf(false)` (docstring: creates a new leaf every call, never reuses) + `setViewState({active:true})` + `revealLeaf` + an unconditional `editorFocus.refocus()` — the focus steal is active-leaf activation's `setEphemeralState({focus:true})` blur, not the reveal — while the pane cascade came from `lastHandyState` being a per-view-instance field, so every newly created panel view polled, saw an undefined prev with Handy still recording, and re-fired `shouldOpenPanel` every ~2 s (e874e87 only stopped the double-fire within one instance). Now: a pure `PanelOpenDecider` in `src/settings-core.ts` owns the prev-state transition memory (prev advances on every poll sample, enabled or not; `shouldOpenPanel` untouched), `view.ts` lost `lastHandyState` and hands every poll sample to `plugin.noteHandyState(state)`, and the plugin's auto path is `showPanelSilently()` + `createSilentPanelLeaf()` (runtime-guarded `ensureSideLeaf(VIEW_TYPE, 'right', {active:false})`, fallback `getRightLeaf(false)` + `setViewState` active:false) — get-or-create + `revealLeaf` only, never activation and never refocus, because `revealLeaf` (verified against the installed runtime) does not blur or steal keyboard focus; it only restores an unfocused OS window (pre-1.7.2 fallback reveals the existing leaf instead of re-creating; a failed reveal is caught so the poll tick survives). Deep review caught that the old exists-bail made auto-open a guaranteed no-op — the poller lives inside the panel leaf, so a leaf always exists when the decider fires — hence the always get-or-create + reveal. Manual ribbon/command opens are reuse-only (`getLeavesOfType(...)[0]` + awaited `revealLeaf`), fixing them spawning duplicate tabs too; the d2969b7 insert-path refocus in `handleInsert` is kept. Tests 196 → 202 (5 `PanelOpenDecider` tests + 2 blip-coverage: a down/unauthorized blip mid-recording re-fires by design = idempotent re-reveal; the duplicate-overclaiming test was deleted), bun test + tsc + esbuild green, deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`, pushed to origin/main. Runtime verification pending on the user: reload the plugin in each vault, start Handy recording from a clicked pane — expect the panel to surface (tab selected, dock expanded) with keyboard focus staying exactly where it is, exactly one panel tab across any number of recording starts; old duplicate tabs from the cascade must be closed manually. Known limitation unchanged: if the panel tab is fully closed (leaf destroyed) polling stops so auto-open can't fire. In-pane toggle + stash (2026-12-08): the header now has an Auto-open on/off button (`link-dictate-co-auto-open-toggle`, flips `openOnRecording` without a row refresh) and recording end collapses the right dock via `stashPanel` so sibling right-dock panes hide too; the next auto-open re-expands.

- Panel rows render through three themes (`settings.displayTheme: 'chips' | 'spine' | 'cards'`, default `chips` from mockup B with spine and cards as alternates): a "Panel theme" dropdown in the settings tab, per-theme DOM renderers in `src/view-themes.ts`, a styles.css "Panel themes" section built on Obsidian vars, and fake-DOM listener-contract tests in `tests/view-themes.test.ts`; visuals reference `mockups/link-display-mockups.html`, in-Obsidian visual check still pending.
- Three sort modes on main (position 22835cd + 87e8c38, in-panel toggle d64f5c2, own-first/combined f2a3215): the settings "Link ordering" dropdown and the in-panel toggle button in the `link-dictate-co-header` row cycle `sortMode` through `position → frequency → frequency-combined` (`SORT_MODES`, `nextSortMode`, `sortModeLabel` in `src/settings-core.ts`, default `position`; persisted `frequency` data keeps meaning frequency, now own-first). Position mode orders current-note targets by their bottom-most occurrence offset in the note (most recently used at top); frequency is own-usage-first — current-note targets by their own link count, folder count tie-break, alpha last (f2a3215 fixed the bug that discarded own counts, degenerating ties to alphabetical with folder-only badges); frequency-combined ranks by the own + folder sum. In every mode the merged "Current note & folder" section keeps current-note rows above folder-only rows (intentional partition) and badges show combined own + folder counts; the standalone same-folder and vault-wide sections stay frequency-ordered. Pure helpers in `src/links.ts` (`LinkOccurrence`, `lastOffsetsByTarget`, `rankByPosition`, `currentNoteCounts`), `mergeCurrentAndFolderRows(currentCounts, folderRows, mode, positions?)` in `src/display.ts`; 247 bun tests pass, deployed, but not yet runtime-verified in Obsidian (mode cycle + labels + badge counts, light/dark).
- Four insert-path fixes (plus the sort-mode work above) on main since 0.6.2, all unreleased and deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`: the focus fix (d2969b7) refocuses the editor before the insert request (`handleInsert` in `src/view.ts`, `drainPendingLinks` in `src/plugin.ts`) so the first press lands in the note, not the panel; inserted wikilinks are basename-only without `.md` — full path kept only on vault-wide basename collision — via `insertTargetFor` in `src/display.ts` (9a9bcf9); rows insert on `pointerdown` with a left-button guard (a97a241) so a mid-click row rebuild can't swallow the insert; and the panel themes keep inline Link Colorer text coloring on target names and alias rows (c6e4fac, restoring the pre-theme-rework `styleForColor` application).
- v0.6.2 (52df7b3 + ffe21bb, released) fixed two live-diagnosed bugs: the first click after dictating did nothing because the panel leaf activating rebuilt the row DOM mid-click (`src/refresh-guard.ts` skips the refresh when the plugin's own view activates), and idle-click tokens got 409 `not_recording` and were dropped (`src/pending-links.ts` queue, cap 5 / 60 s TTL, amber dots, single-flight FIFO drain when recording starts, retry on error). Side fix (not in repo): ZettelPublish and Journal had default plugin config (port 48213, empty secret) while Handy listens on 48212 with a token — corrected `data.json` written into both vaults directly.
- Panel colors come from Link Colorer 2.1.0's official public plugin API via `src/linkcolor-api.ts` (0.6.0 replaced the 809-line reverse-engineered replica): `pickApi` resolves `getApi()` / `window.linkColorerApi` guarded on `version === 1` + `isReady` and colors re-resolve every refresh, so lazy-load stays resilient; refresh triggers remain the host's `link-colorer:recolor` workspace event plus Obsidian's `css-change`. Each theme renderer applies the resolved accent both decoratively (`--ldc-accent` for bars, borders, tints) and inline on target and alias chip/pill/button text via `styleForColor`; folder/count spans stay muted and a null accent applies nothing.
- Core flow unchanged: `pointerdown` on a panel row POSTs the wikilink token (basename/alias form per `insertStyle`) with Bearer auth to `127.0.0.1:<port>/insert`, `/state` polled ~2 s for idle/recording styling (and the idle→recording transition now auto-opens the panel when `openOnRecording` is on), editor refocus + green sent-link dots (0.6.1) intact; per-section toggles, merged current-note + same-folder section with `fromCurrent` priority, basename display with collision suffixes, alias rows, and the link filter all intact. Panel refreshes are gated through `src/data-ready.ts` (`isDataReady` + `createDataGate`): until the metadata cache resolves every demanded path — current note, same-folder `used`-alias sources, row targets — the last complete panel stays visible (500 ms retries, render-anyway after 10 s), fixing the alias-less-rows flash during startup indexing, recolor storms, and note switches. 247 bun tests pass, tsc + esbuild green; "relevant links" (2-hop) section still future.

## How to run

```bash
bun install
bun run build   # typecheck + esbuild; outputs main.js
bun run test
```

## Architecture

- `main.ts` re-exports `src/plugin.ts`.
- `src/plugin.ts` loads merged settings, registers the sidebar view, ribbon icon, setting tab, and debounces metadata-cache refreshes; it also owns the `PanelOpenDecider` — `noteHandyState(state)` feeds every Handy poll sample into the decider and, on the idle→recording edge, auto-opens the panel via `showPanelSilently()` / `createSilentPanelLeaf()` (ensureSideLeaf get-or-create + revealLeaf; never activation, never refocus).
- `src/view.ts` renders the `link-dictate-co-header` row (status pill, sent/pending dots, and the sort-mode toggle button) plus the current-note, same-folder, and vault-wide link sections, applies colorer colors, polls Handy state (every poll sample is handed to `plugin.noteHandyState(state)` — the view holds no prev-state memory), and dispatches inserts.
- `src/view-themes.ts` holds the per-theme panel DOM renderers (chips / spine / cards) keyed off `settings.displayTheme`; `src/view.ts` delegates row rendering to it.
- `src/handy-client.ts` is transport-agnostic (injected `Transport`) so tests never touch the real Handy app.
- `src/transport.ts` wires Obsidian's `requestUrl` for the production transport.
- `src/links.ts`, `src/token.ts`, and `src/settings-core.ts` are pure helpers with full test coverage; `links.ts` also holds the position-mode helpers (`LinkOccurrence`, `lastOffsetsByTarget`, `rankByPosition`, `currentNoteCounts`) and `settings-core.ts` holds the sort-mode cycle (`SORT_MODES`, `nextSortMode`, `sortModeLabel`) and the recording-start auto-open pieces — `shouldOpenPanel` (the decision) and `PanelOpenDecider` (the plugin-owned prev-state transition memory feeding it).
- `src/display.ts` holds basename/collision/alias row helpers, `insertTargetFor` for the inserted wikilink format (basename-only, full path only on vault-wide collision), and `mergeCurrentAndFolderRows` (merged current-note + same-folder section; takes current-note counts, sort mode, and positions); `src/linkcolor-api.ts` wraps the official Link Colorer public API (`pickApi` selector) for panel colors.
- `src/editor-focus.ts` duck-types and remembers the last active markdown editor leaf (via `active-leaf-change`) so `handleInsert` refocuses it before each insert request (and `drainPendingLinks` before each drained token); refocus is insert-path only — the auto-open reveal path never refocuses.
- `src/sent-links.ts` is a pure sent-link dot tracker (cap 6) for tokens Handy accepted during the current recording; `view.ts` renders the dots next to the status pill.
- `src/refresh-guard.ts` decides when an `active-leaf-change` should refresh the panel; `src/plugin.ts` skips the refresh when the newly-active leaf is the plugin's own view, so editor-to-panel clicks aren't swallowed by a mid-click DOM rebuild.
- `src/pending-links.ts` is the pure pending-token queue (cap 5, 60 s TTL) for links clicked while Handy is idle; the queue drains single-flight FIFO once recording starts (amber dots until then) and retries on error.
- `src/data-ready.ts` is the pure panel-refresh gate: `isDataReady` checks `metadataCache.getCache()` for every demanded path (current note, same-folder `used`-alias sources, rendered rows' targets — an existing `.md` with a null cache counts as not ready, missing or non-`.md` as ready), and the injectable `createDataGate(clock, …)` state machine retries every 500 ms until a 10 s deadline keyed to the sorted demand-set signature, after which the render proceeds anyway; `view.ts` skips the DOM entirely while not ready and cancels the gate in `onClose`.
- `src/settings.ts` provides the Obsidian `SettingTab` UI.

## Log

### 2026-12-14 — Panel refresh waits for alias caches to resolve

Fixed the recurring "panel updates to alias-less rows" symptom during startup indexing, recolor storms, and note switches, with two commits on origin/main (5626e7b + 1634e15) deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh` (hashes verified byte-identical to the repo build): a new pure gate module `src/data-ready.ts` checks the metadata cache for every path a render would demand (current note, same-folder `used`-alias sources, all rendered rows' targets — an existing `.md` with a null cache counts as not ready, a missing or non-`.md` path as ready), and while anything is unresolved the view returns without touching the DOM so the previous complete panel stays visible, retrying every 500 ms against a 10 s deadline after which it renders anyway (deadline degrades to the old behavior, cleared only on a ready render). A deep-review fix (1634e15) keyed the retry deadline to the sorted signature of the demanded path set via an injectable `createDataGate(clock, {maxWaitMs, retryDelayMs})` so a stuck note no longer inherits a previous note's spent countdown and a fresh window re-arms per new demand set after expiry, and returns `[]` for an empty current path (empty means "no active file", not vault root) so unrelated root files' aliases no longer leak into `used`-mode rows; `view.ts` dropped its ad-hoc timer fields for one `dataGate` field, cancelled in `onClose`. Tests went 225 → 247 passing (14 data-ready unit tests + 7 gate state-machine tests with a fake clock), tsc + esbuild clean; runtime verify inside Obsidian still pending (user).

Next: user runtime verify inside Obsidian — after a cold start the panel should hold complete rows (never alias-less) through startup indexing, a recolor storm, and a note switch instead of flashing partial data.

Discord: https://discord.com/channels/1486966847810043924/1582084956195393587

### 2026-12-13 — Panel colors read the exact page color via Link Colorer's extended API

The panel's link colors now come from Link Colorer API v1's new optional `getDisplayColorForLink(text, {sourcePath})` (7b09ac7, pushed to main): with the active file's path the API returns the exact color the editor paints for that link — including the per-page collision-repair hue shifts the old `getColorForLink` never saw — via a basename↔full-path probe (full path preferred for rows whose basenames collide across folders, reusing the pre-existing `groupCollisions` set) and a graceful fallback to `getColorForLink` on older provider builds. Probes run `cachedOnly: true` first (page-registry or pinned cache color, never triggers a provider prediction), then one prediction. A deep-review fix (c460348) removed the initially added `api.onRecolor` subscription: it duplicated the pre-existing workspace `link-colorer:recolor` listener (double DOM rebuild per recolor, plus it latched a stub no-op unsubscribe when the provider loaded later); the single workspace listener covers both load orders. Tests 225/225 (12 new in `tests/linkcolor-api.test.ts`), typecheck/build clean, deployed to Novel-Writing, ZettelPublish and Journal.

Next: user runtime verify — reload Obsidian, confirm panel rows match the editor page hue on a collision-heavy chapter, including right after folder switches and Reroll Colors.

Discord: https://discord.com/channels/1486966847810043924/1581598609823240345

### 2026-12-08 — in-pane auto-open toggle + auto-stash on recording end

Added an in-panel Auto-open on/off toggle (header button `link-dictate-co-auto-open-toggle`, immediately before the sort toggle) that flips `openOnRecording` and persists via saveData without a row refresh (class `ldc-auto-open-on` tints it accent), and a stash-on-recording-end path: `PanelOpenDecider` now also returns `stash` (true only on enabled recording→idle, never on unauthorized/down synthesized by poll errors), and `plugin.noteHandyState` collapses the right dock (`stashPanel`) before the open early-return. `shouldStashPanel` and `autoOpenLabel` helpers added to settings-core; `dock.collapse()` best-effort inside try/catch. 213 bun tests pass (was 202), tsc + esbuild clean; deployed to Novel-Writing, ZettelPublish, Journal via sendToNovelVault.sh. Runtime verify pending (see below).

Next: user runtime verify — start recording → panel opens; stop → dock stashes; toggle off → no open/no stash; mid-recording flip → no stash; cycle 3–4× stays healthy; note sibling right-dock panes also hide on stash and re-expand on next auto-open.

Discord: https://discord.com/channels/1486966847810043924/1579763234045693985

### 2026-12-07 — auto-open runtime failure fixed: focus steal + pane cascade

The user's runtime verification of the 2026-12-05 auto-open feature failed two ways: when Handy recording started, the auto-open (a) violently pulled keyboard focus from the pane the user was clicking on the right side and (b) opened many panes instead of one. Root cause, verified from code, bundled typings, and the decompiled installed Obsidian 1.15.1 runtime: `activateView()` used `workspace.getRightLeaf(false)`, which per its API docstring creates a new leaf on every call (never reuses), combined with `setViewState({active:true})` + `revealLeaf` + an unconditional `editorFocus.refocus()` — the focus steal is active-leaf activation's `setEphemeralState({focus:true})` blur, not the reveal; and the multi-pane cascade came from `lastHandyState` being a per-view-instance field, so every newly created panel view polled immediately, saw an undefined prev with Handy still recording, and re-fired `shouldOpenPanel` → a new leaf every ~2 s of recording (e874e87 had only stopped the double-fire within one instance). Fix commits 2d72836 + 75a7d30 (pushed to origin/main): a pure `PanelOpenDecider` in `src/settings-core.ts` now owns the prev-state transition memory inside the plugin (prev advances on every poll sample whether enabled or not; `shouldOpenPanel` untouched), `view.ts` lost `lastHandyState` and hands every poll sample to `plugin.noteHandyState(state)`, and the plugin gained `showPanelSilently()` + `createSilentPanelLeaf()` — runtime-guarded `ensureSideLeaf(VIEW_TYPE, 'right', {active:false})` with a fallback of `getRightLeaf(false)` + `setViewState` active:false — and deep review caught that the exists-bail made auto-open a guaranteed no-op (the poller lives inside the panel leaf, so a leaf always exists when the decider fires), so the auto path now always runs `ensureSideLeaf` get-or-create + reveal (default `reveal:true` expands the dock and selects the tab, never activation) after verifying against the installed Obsidian runtime that `revealLeaf` does not blur or steal keyboard focus (it only restores an unfocused OS window; the pre-1.7.2 fallback reveals the existing leaf instead of re-creating; a failed reveal is caught so the poll tick survives); `activateView()` for manual ribbon/command opens is reuse-only via `getLeavesOfType(VIEW_TYPE)[0]` + awaited `revealLeaf`, fixing manual opens spawning tabs too, and no `editorFocus.refocus()` runs on the auto path (the d2969b7 refocus in `handleInsert` is kept). Tests 196 → 202 (5 `PanelOpenDecider` tests + 2 blip-coverage: a down/unauthorized blip mid-recording re-fires by design = idempotent re-reveal; the duplicate-overclaiming test was deleted), bun test + tsc + esbuild green, deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`. Design note for future work, recorded because the API docstrings alone are ambiguous: `revealLeaf` never steals keyboard focus, and `setViewState` only re-instantiates views when the leaf's type differs or the leaf is deferred.

Next: user runtime verify — reload the plugin in each vault, start Handy recording from a clicked pane: the panel should surface (tab selected, dock expanded) with keyboard focus staying exactly where it is, exactly one panel tab across any number of recording starts; close the old duplicate panel tabs from the cascade manually.

https://discord.com/channels/1486966847810043924/1579392770102136835

### 2026-12-05 — auto-open panel when Handy starts recording

Added a "Open panel when recording starts" toggle (new `openOnRecording` setting, default true) so the link panel reveals itself on the idle→recording transition instead of needing a manual tab click. Pure `shouldOpenPanel(prevState, state, enabled)` in `src/settings-core.ts` makes the decision (undefined prev = fires on the first recording poll; otherwise a genuine prev !== 'recording' → 'recording' edge while enabled), `HandyState` is now exported from `src/handy-client.ts`, and `pollState()` in `src/view.ts` remembers `lastHandyState` and calls the new plugin method `openPanelOnRecording()` on the transition — it reuses the existing `activateView()` reveal then immediately `editorFocus.refocus()` so Handy's dictated text keeps landing in the note (panel activation would otherwise steal editor focus at dictation start). Commit e874e87 stores `lastHandyState` synchronously after the decision and before awaiting the reveal, closing a double-fire window on overlapping polls and an every-poll re-fire if `activateView` threw. Refresh-guard verified: the programmatic reveal fires `active-leaf-change` but the guard skips refresh for the plugin's own view type. Tests 186 → 196 (7 transition tests in `tests/settings.test.ts` pinning default/preserve/coerce for `openOnRecording`), bun test + tsc + esbuild green, deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh` (hashes verified). Not yet runtime-verified in Obsidian — whether the panel opens once per recording start and whether editor focus survives the reveal need a live check; known limitation: if the panel tab is fully closed (leaf destroyed), polling stops and auto-open cannot fire.

Next: live check in Obsidian — start Handy recording from another window, confirm the panel opens exactly once and the dictation still lands in the note.

https://discord.com/channels/1486966847810043924/1578663893704904806

### 2026-11-29 — three sort modes: own-first and combined frequency ordering

Fixed a real bug in the merged "Current note & folder" section: frequency order ranked current-note targets by other same-folder files' counts only — the note's own link counts were discarded, so ties degenerated to alphabetical and badges showed folder-only counts. Commit f2a3215 (pushed to origin/main) turns the sort toggle into a three-mode cycle — position → frequency → frequency-combined — where frequency is own-usage-first (own count desc, folder count tie-break, alpha last) and frequency-combined ranks by the own + folder sum; in every mode the merged badge shows combined own + folder counts and current-note rows stay above folder-only rows (intentional partition). Supporting changes: `SORT_MODES` / `nextSortMode` / `sortModeLabel` in `src/settings-core.ts`, a new `currentNoteCounts` helper in `src/links.ts` (current-note links derive from it, same output), the `mergeCurrentAndFolderRows` signature in `src/display.ts`, 3-mode labels/tooltips/CSS tints in `src/view.ts` + `styles.css` (combined uses `--color-cyan`), and two new settings dropdown options ("Frequency (this note first)" and "Combined (own + folder)"). Persisted `frequency` data keeps meaning frequency (now own-first); default stays `position`. Tests 173 → 186 passing, typecheck clean, deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`; analytic review PASS after review fixes (tooltip wording, stronger tie-break test, position-badge pin, partition pin, distinct CSS tint). Not yet runtime-verified in Obsidian by the user.

Next: user visual check inside Obsidian — cycle the three modes, check labels and badge counts, light and dark.

https://discord.com/channels/1486966847810043924/1576503445475692737

### 2026-11-29 — inline accent coloring restored on panel text

Fixed a theme-rework regression: the panel themes (chips/spine/cards in `src/view-themes.ts`) kept the Link Colorer color only as the decorative CSS var `--ldc-accent` (bars, borders, tints) and dropped the pre-rework inline text coloring that 723e9d6^ applied via `styleForColor` to the target span and alias rows. Commit c6e4fac restores inline `styleForColor` on the target name and alias chip/pill/button text in all three renderers; folder/count spans stay muted and a null accent applies nothing. 4 new tests (177 bun tests pass), deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`; reviewer verdict pass, deep review skipped.

Next: user visual check inside Obsidian — accent-tinted target and alias text across the three themes, light and dark.

https://discord.com/channels/1486966847810043924/1576503184149450873

### 2026-11-29 — in-panel sort toggle: switch link ordering from the panel

Added a sort button to the panel itself so ordering no longer requires the settings menu (commits d64f5c2 + 6d7c82e): `view.ts` builds a `link-dictate-co-header` flex row as the first child of the view root — the existing status/sent/pending poll elements moved into it untouched — with a button on the right edge (`margin-left: auto`) showing the CURRENT ordering mode ("Position order"/"Frequency order", tooltip announces the switch target) and theme-aware mode classes. Click runs `nextSortMode()` (settings-core.ts) → saveData → renderSortButton() → refresh(), the same render path as the settings dropdown with zero duplicated sorting logic; the settings dropdown reads live state so the two stay in sync (an already-open settings tab doesn't repaint until reopened). Tests: 4 new in `tests/settings.test.ts` (cycle pin, stateful 2-cycle, persistence round-trip via `mergeSettings`, unknown-value fallback) — 173 bun tests pass, typecheck + build clean. Deployed to Novel-Writing, ZettelPublish, and Journal (hashes verified); not installed in TestPlugin/SupremeVault. No separate critique pass (small, test-pinned).

Next: user visual check inside Obsidian after reloading — header layout + sort button in light and dark.

https://discord.com/channels/1486966847810043924/1576160736076505161

### 2026-11-29 — panel themes: chips, spine, and cards layouts

Designed three panel layouts as HTML mockups (mockups/link-display-mockups.html, 1e0ac25) — A vertical spine, B chips header + grid, C cards with full-width buttons, plus D/E variants — and the user picked B as the default with A and C as alternates. Implemented theme switching: `settings.displayTheme ∈ {chips | spine | cards}` (default `chips`) with a whitelist fallback in `mergeSettings`, a "Panel theme" dropdown in the settings tab (7dad09b, 9d65e17), per-theme DOM renderers in new `src/view-themes.ts` rewired into `src/view.ts` (4af3404, 723e9d6), and a styles.css "Panel themes" section using Obsidian vars instead of the mockup hexes (51f0477). Deep-review fixes (c55b146, fe2a232): completed the `.ldc-chip` button reset against Obsidian's base button rule, block display for pill/card buttons so ellipsis works, skip empty chip grids, removed `accentCss`/`firstAlias` dead fields, added Enter/Space keydown activation on alias buttons while keeping the pointerdown-only insert semantics from a97a241, chip from-current inset box-shadow, cursor affordances, and a default switch branch. 169 bun tests pass (listener-contract tests with a fake-DOM shim in `tests/view-themes.test.ts`), build clean, deployed to all three vault plugin folders via `sendToNovelVault.sh`.

Next: user visual check of the three themes in Obsidian (visuals reference mockups/link-display-mockups.html).

https://discord.com/channels/1486966847810043924/1576489104223375472

### 2026-11-29 — position sort mode: recently used links at the top

Added a "position" sort mode to the link panel (commits 22835cd, 87e8c38, pushed): a new `sortMode: 'position' | 'frequency'` setting (default `position`) with a "Link ordering" dropdown in the settings tab. In position mode, current-note link targets are ordered by their bottom-most occurrence offset in the current note (most recently used at top, targets with no in-note position at the end), links used in other files of the same folder stay in the panel frequency-ordered below, and the standalone same-folder and vault-wide sections remain frequency-ordered. Implemented with pure helpers `LinkOccurrence`, `lastOffsetsByTarget`, and `rankByPosition` in `src/links.ts`, an optional positions param in `mergeCurrentAndFolderRows` (`src/display.ts`), and `currentNoteLastPositions` glue in `src/view.ts`; tests went 142 → 159 green, deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`, reviewer PASS with two non-blocking tie-break nits.

Next: runtime-verify position ordering inside Obsidian — a just-used link should jump to the top of the panel.

https://discord.com/channels/1486966847810043924/1576488529620508736

### 2026-11-20 — focus fix: refocus editor before Handy insert

Root-caused the "alias needs two presses" symptom: clicking a panel row moves keyboard focus to the panel, Handy injects keystrokes into the focused element, and the plugin only refocused the editor after the insert response — so the first insert landed in the panel instead of the note. Fix d2969b7 (pushed): `handleInsert` in `src/view.ts` refocuses the editor before the insert request, and `drainPendingLinks` in `src/plugin.ts` refocuses per drained token. 142 bun tests pass, typecheck clean; deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`.

Next: runtime-verify in Obsidian — a mid-recording insert lands in the editor on the first press.

https://discord.com/channels/1486966847810043924/1573013045746204704

### 2026-11-20 — basename-only wikilinks + pointerdown inserts

Two fixes committed and pushed to main after the 0.6.2 release (9a9bcf9, a97a241). Inserted wikilinks are now basename-only without `.md` — `[[Char - Si Lian|Si Lian]]` instead of a full-path target — with the full path kept only when the basename collides vault-wide: a new pure `insertTargetFor` helper in `src/display.ts` computes it from the live vault file list inside `view.ts` `handleInsert`, so plain and alias insert styles both use it. Panel rows now fire the insert on `pointerdown` with a left-button guard instead of `click`, fixing inserts lost when a row is rebuilt between press and release (the same mid-click DOM-rebuild class as 0.6.2's first-click bug). 142 bun tests pass, typecheck clean; deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`.

Next: runtime-verify in Obsidian — inserted links resolve in a vault with duplicate basenames, and a mid-recording insert lands on the first press.

https://discord.com/channels/1486966847810043924/1573013045746204704

### 2026-11-18 — v0.6.2: first-click fix + pending queue + vault config fix

v0.6.2 ships two fixes diagnosed from live Handy logs. First-click bug: clicking from the editor into the panel made the panel leaf active, Obsidian fired `active-leaf-change`, and the handler rebuilt the row DOM synchronously so the browser never fired the click event — the first click after dictating did nothing. New pure `src/refresh-guard.ts` exports `shouldRefreshForLeafChange`, and `src/plugin.ts` now skips `refreshView(true)` when the newly-active leaf is the plugin's own view, so editor-to-panel clicks register. Pending queue: Handy's POST `/insert` returns 409 `not_recording` when clicked while Handy is idle; the token was dropped with only a transient notice. New pure `src/pending-links.ts` tracker (cap 5, drops oldest, 60 s TTL) queues the token, `view.ts` renders amber pending dots, and a plugin-level single-flight FIFO drain runs when `pollState()` reports `recording`, moving successful inserts into the green sent-link dots; unauthorized and buffer-full responses drop with the existing notices, while error/not_recording leave the token queued to retry next poll. Side finding from the same logs: the ZettelPublish and Journal vaults still had default plugin config (port 48213, empty secret) while Handy runs on 48212 with a token, so those two vaults could never have inserted anything — fixed by writing `data.json` (port 48212 + the Handy token) into both vaults directly (vault config, not in the repo). 137 bun tests pass with tsc + esbuild green; analytic review passed and the deep review verdict was SHIP. Released 0.6.2 (52df7b3 + ffe21bb, tag 0.6.2 pushed, release workflow triggered) and deployed the same main.js build (hash d8edb672) to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`.

Next: user runtime verify — first click from editor into panel mid-recording inserts immediately (green dot + refocus); click while Handy is idle → amber dot → start recording → dot turns green and the token lands in the transcription.

https://discord.com/channels/1486966847810043924/1572311227974025228

### 2026-11-17 — v0.6.1: editor refocus + sent-link dots

v0.6.1 shipped two fixes from a live debugging session: live Handy logs proved that clicking a panel row moved keyboard focus to the sidebar, so Handy pasted the mid-recording transcription into a sidebar row and it was lost (a 26-char dictation + 45-char token showed up in a sidebar row, flagged by AX paste-verify). New `src/editor-focus.ts` is a duck-typed tracker that registers the last active markdown view via the `active-leaf-change` event, and `handleInsert` refocuses that editor only on a successful insert. Sent-link dots: a new pure `src/sent-links.ts` tracker (cap 6, drops oldest) records one token per accept, renders a green dot per token Handy accepted during the current recording next to the status pill (hover title = the token text), clears when state polling reports not-recording, and re-renders on panel reopen so mid-recording state survives; both trackers are unit-tested, 121 bun tests total with tsc + esbuild green. Analytic and deep reviews passed (deep verdict SHIP, no required changes; non-blocking nits: second panel leaf repaints on poll only, and clear fires on network-blip statuses too). Released 0.6.1 (e2d6284, https://github.com/Caffa/link-dictate-co/releases/tag/0.6.1), deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`.

Next: user runtime-test — start Handy recording, dictate, click a link, keep dictating, stop: transcription + `[[link]]` should land in the note and a dot should appear while recording.

https://discord.com/channels/1486966847810043924/1572199421456814152

### 2026-11-17 — v0.6.0: official Link Colorer API replaces the color replica

v0.6.0 deleted the 809-line reverse-engineered color pipeline (`colorer.ts`, `colorer-palettes.ts`, and its 27 pipeline tests) and replaced it with Link Colorer 2.1.0's official public plugin API: the new ~57-line `src/linkcolor-api.ts` resolves the API defensively (`pickApi` picks `getApi()` / `window.linkColorerApi`), guards on `version === 1` and `isReady`, and calls `getColorForLink` per panel refresh, so panel colors exactly match already-rendered links by contract — misses recompute deterministically and the API is re-resolved every refresh, keeping lazy-load resilient. The `link-colorer:recolor` workspace event and `css-change` refresh triggers are retained; no onRecolor subscription is needed. A post-migration review pass extracted the `pickApi` selector into its own tested unit, added throttled debug logging for incompatible API versions, and fixed the blueprint test count (909f159, 899d0f5, c51f3c7). 111 bun tests pass; released 0.6.0 (https://github.com/Caffa/link-dictate-co/releases/tag/0.6.0) and deployed to Novel-Writing, ZettelPublish, and Journal via `sendToNovelVault.sh`.

Next: runtime-verify inside Obsidian — panel colors vs reading view in ZettelPublish, including lazy-load timing.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-17 — v0.5.0 + v0.5.1: merged panel section, alias display mode, colorer re-verified

v0.5.0 (7 commits) merged the current-note and same-folder sections into a single section when both toggles are on (current-note links prioritized by folder count, marked with a `fromCurrent` marker), added an alias display mode setting (`all` | `used`, default `used` — only aliases actually used as `[[Target|Alias]]` in the current note or same folder, found via a metadataCache links scan), clickable alias hover styling, and display-only filter trimming (`trimFilterFromBasename` strips the matched filter substring from shown names). The colorer normalize step was re-verified byte-level against link-colorer 2.0.8 main.js (decodeURIComponent + single stripPrefixOnce + trim/lowercase, `.md` not stripped), switched to the live `getLinkColorMap` lookup with lazy-plugins load resilience, and proven equivalent 630/630 identical hex vs the ground-truth pipeline over real vault paths. A review pass caught a v0.5.0 regression — same-folder-only panels showed the "No links yet" hint under a populated list — fixed in 0.5.1; 107 bun tests pass, released 0.5.0 + 0.5.1 (https://github.com/Caffa/link-dictate-co/releases/tag/0.5.1) and deployed to Novel-Writing, ZettelPublish, and Journal.

Next: runtime-test all 0.5.x UI changes inside Obsidian (colors will only appear after lazy-plugins loads link-colorer 5–15 s in and the panel refreshes).

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-17 — v0.4.0: configurable link filter

Added a user-configurable link filter so only notes whose display name or full path match a comma-separated substring list appear in the panel. Implemented as a new `linkFilters: string` setting (default empty, non-string values coerced to `""`), a "Link filter" text input placed before the Panel sections group, and two pure helpers in `src/display.ts`: `parseLinkFilters` splits/trim/lowercases the raw string, and `targetMatchesFilters` checks the lowercased target basename and full path against the filters. The filter is applied in `src/view.ts` to each section's ranked target list immediately before rendering, so alias rows, collision folder suffixes, and Link Colorer styling only run on surviving rows. Existing per-section "No links available" hints cover fully filtered sections automatically. Tests increased from 73 to 85; `bun test`, `bun run build`, and typecheck green. Released 0.4.0 (https://github.com/Caffa/link-dictate-co/releases/tag/0.4.0) and deployed to Novel-Writing, ZettelPublish, and Journal vaults via `sendToNovelVault.sh`.

Next: runtime-test the filter inside Obsidian with a live vault; verify entering "Char - " hides non-character notes across all three sections while preserving ranking.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-17 — v0.3.1: colorer matches reading view, alias rows always insert alias form

Ran a byte-level diff against the user's link-colorer main.js plus a pipeline simulation over the real vault, which caught three color divergences and the inert-alias behavior; fixed all four so colors match the reading view: read `instance.getColorUsageStats` first (falling back to `getColorUsageMap`), normalize usage counts only over the active palette/theme/seed slot keys, strip prefixes once like the live plugin, and fall back to the vibrant palette for unknown palette names. Alias sub-row clicks now bypass the `insertStyle` setting and always insert `[[Target|Alias]]`, while main rows keep the existing `insertStyle` semantics. Also deduped alias rows per target and skipped aliases that match the note basename case-insensitively, computed the basename once per row, and removed an unused `row.dataset.target`. Total tests now 73, build and typecheck green. Released 0.3.1 (https://github.com/Caffa/link-dictate-co/releases/tag/0.3.1) and deployed to Novel-Writing, ZettelPublish, and Journal vaults via `sendToNovelVault.sh`.

Next: runtime-test the updated color integration inside Obsidian against the user's actual Link Colorer setup; verify alias rows insert the alias form.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-17 — v0.3.0: basename display, aliases, and Link Colorer colors

Shipped after a Discord user request: redesigned panel rows to show note basenames with `.md` stripped (path hidden; a faint parent-folder suffix appears only when a section list contains multiple targets with the same basename), and added nested frontmatter-alias sub-rows that insert `[[Target|Alias]]` on click. The main row uses frontmatter aliases when `insertStyle` is `alias`, so the setting is no longer inert and no manual alias map is needed. Added Link Colorer integration (`src/colorer.ts` + `src/colorer-palettes.ts`) that replicates the live plugin's djb2-variant hash, recursive prefix stripping, least-used palette slot, and HSL jitter; it defensively reads the link-colorer instance's settings and usage stats, and bails to the default panel text color if anything is missing. Registered the `css-change` workspace event to refresh the panel when the user re-rolls colors. Added `src/display.ts` helpers and tests; total test count is now 65, with `bun run build` and `bun run typecheck` green. Released 0.3.0 (https://github.com/Caffa/link-dictate-co/releases/tag/0.3.0) and deployed to Novel-Writing, ZettelPublish, and Journal vaults via `sendToNovelVault.sh`.

Next: runtime-test the new row display and color integration inside Obsidian against the user's actual Link Colorer setup; verify the replicated colors match the reading-view colors for a few sample notes.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-16 — v0.2.0/v0.2.1: per-section toggles + same-folder links

Added per-section settings toggles and a new "Links in same folder" panel section (exact-directory aggregation, ranked by count) after measuring vault-wide top-25 aggregation at 6–12 ms on the 13k-file Novel-Writing vault — negligible, so the toggles are about workflow choice rather than speed. Released 0.2.0, then fixed the no-active-file edge (vault-root links were showing under "Same folder") and excluded the current note from its own same-folder aggregation in 0.2.1. Deployed to Novel-Writing, ZettelPublish, and Journal vaults via the new sendToNovelVault.sh (pattern copied from obsidian-sticky-headings-no-flicker); 32 bun tests passing. Releases: https://github.com/Caffa/link-dictate-co/releases/tag/0.2.0 and https://github.com/Caffa/link-dictate-co/releases/tag/0.2.1.

Next: runtime-test inside Obsidian; add the "relevant links" (e.g. 2-hop) section for Zettelkasten.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-16 — v0.1.1: deep-review fixes

Shipped the deep-review fixes as release 0.1.1: `requestUrl` now uses `throw:false` so 401/409 responses are handled, the view's `containerEl` was renamed `rootEl` per the Obsidian leaf contract, tab switches refresh only the current-note section, and 413 buffer-full responses get a distinct notice; dead settings code was removed. Repo pushed to github.com/Caffa/link-dictate-co with releases 0.1.0 and 0.1.1; 22 tests and the build typecheck are green.

Next: runtime-test the plugin inside Obsidian against a running Handy app.

https://discord.com/channels/1486966847810043924/1571844263661277194

### 2026-11-16 — v0.1.0 build + tests green

Built the plugin end-to-end, copied release scripts from `obsidian-sticky-headings-no-flicker`, wrote bun integration tests against a throwaway server, and verified `bun run build` plus `bun test`.

Next: runtime test inside Obsidian once the Handy voice-insert API is running locally.
