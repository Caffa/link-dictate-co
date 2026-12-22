# Plan: badge mode toggle — counts ⇄ initials

## Context Read (verified spot-checks)
- `view-themes.ts:6-13` — `ThemeRowModel { base: string; folder: string | null; count: number; aliases: string[]; accent: string | null; fromCurrent: boolean }`
- `view.ts:472-500` — ONE `renderThemeRow` call site; every row built from a link `target`: `base = displayBase` (filtered basename), `folder = collisions.has(base) ? parentDirOf(target) : null`. **There are no folder-only rows.**
- `view.ts:91-95` constructor builds `sortToggleEl`; `201-209` `renderSortButton()` (label/tooltip/aria + `ldc-sort-*` class); `211-216` `handleToggleSortMode()` (flip → `saveData` → re-label → `refresh()`).
- `view-themes.ts:19-35` `renderThemeRow(list, theme, row, handlers)` dispatches to private `renderChipsRow`/`renderSpineRow`/`renderCardsRow`. Count spans: chips `95-97`, spine `129-134`, cards `163-168`; all `if (row.count > 0)`, inside the main div that carries `bindInsert`.
- `settings-core.ts:5-7` `SortMode`/`SORT_MODES`; interface `9-21`; `DEFAULT_SETTINGS` `23-35`; `nextSortMode` `37-43`; `sortModeLabel` `45-54`; `mergeSettings` sortMode whitelist `138-141`.
- `styles.css` — `.link-dictate-co-sort-toggle` rules at `65/85/94/100/105`; `.link-dictate-co-count` at `207`; theme count rules `369/449/545`.
- `BLUEPRINT.md` — `## Log` line 53; entries `### YYYY-MM-DD — title (hash)`, newest first.
- Sizes: `view.ts` 612 (already >500), `view-themes.ts` 176, `display.ts` 174, `settings-core.ts` 150, `styles.css` 570.

## Resolution: folder-row fallback
view.ts rows always come from a target, so `base` is the primary display name; `folder` is a disambiguator only on basename collision. Monogram source chain: `row.base` → `row.folder` → `''` (badge hidden). Alias rows always monogram `row.base`.

## Resolution: helper home
`initialsOf` lives in **src/display.ts**: it is the pure string-helper module already unit-tested in `tests/display.test.ts`, and `view-themes.ts` (DOM-only by header comment) imports it cleanly. (Reconciles the two research notes; view-themes keeps only DOM renderers.)

## Assumptions
1. Binary global mode, all themes; no third state, no settings-tab UI (accepted interpretation).
2. 'count' path byte-identical: same classes, same `count > 0` gate, **no title attr** (today's spans have none).
3. 'initials' gate: render iff monogram non-empty, regardless of count; numbers never shown in initials mode.
4. `badgeMode` is a required trailing param on `renderThemeRow` (no default) so missed call sites are loud.
5. Marker class `ldc-initials` added in initials mode alongside the reused count classes.

## Ordered Steps For minion-builder

1. **src/settings-core.ts**
   a. After `SORT_MODES` (line 7): `export type BadgeMode = 'count' | 'initials';` and `export const BADGE_MODES: readonly BadgeMode[] = ['count', 'initials'];`
   b. `LinkDictateCoSettings`: add `badgeMode: BadgeMode;` after `sortMode` (line 18).
   c. `DEFAULT_SETTINGS`: add `badgeMode: 'count',` after `sortMode` (line 32).
   d. After `sortModeLabel` (line 54): `nextBadgeMode(mode)` mirroring `nextSortMode` over `BADGE_MODES` with wrong-index fallback `'count'`; `badgeModeLabel(mode)`: `'count' → 'Badges: counts'`, `'initials' → 'Badges: initials'`.
   e. `mergeSettings`, after the `displayTheme` block (~147), mirror the sortMode whitelist (`138-141`): `if ('badgeMode' in raw) { const m = raw.badgeMode as BadgeMode; out.badgeMode = BADGE_MODES.includes(m) ? m : 'count'; }`
2. **src/display.ts** — add `export function initialsOf(name: string): string` near `basenameOfTarget` (algorithm below). No other display.ts change.
3. **src/view-themes.ts**
   a. Add imports: `import { initialsOf } from './display';` and `import type { BadgeMode } from './settings-core';`
   b. `renderThemeRow`: add trailing required param `badgeMode: BadgeMode`; pass through to all three renderers.
   c. Each renderer: add trailing `badgeMode: BadgeMode` param; replace its count-span block (chips `95-97`, spine `129-134`, cards `163-168`) with `renderBadge(main, row, [...classes], badgeMode)` using the exact legacy class arrays: chips `['link-dictate-co-count']`, spine `['link-dictate-co-count', 'ldc-spine-count']`, cards `['link-dictate-co-count', 'ldc-card-count']`.
   d. New private `renderBadge(main: HTMLElement, row: ThemeRowModel, classes: string[], badgeMode: BadgeMode): void`:
      - count mode — exactly today's shape: `if (row.count > 0) main.createSpan({ cls: classes.join(' '), text: String(row.count) });`
      - initials mode — `name = row.base || row.folder || ''; mono = initialsOf(name); if (mono === '') return; title = row.count > 0 ? \`${name}, count ${row.count}\` : name;` → `main.createSpan({ cls: classes.join(' ') + ' ldc-initials', text: mono, title });`
4. **src/view.ts**
   a. Extend the `./settings-core` import with `nextBadgeMode, badgeModeLabel`.
   b. Add `private badgeToggleEl!: HTMLElement;` beside the `sortToggleEl` declaration (mirror its exact form).
   c. Constructor, after line 95 (`this.renderSortButton();`): `this.badgeToggleEl = headerEl.createEl('button', { cls: 'link-dictate-co-badge-toggle' });` + click listener → `void this.handleToggleBadgeMode();`, then call `this.renderBadgeButton();`.
   d. `renderBadgeButton()` mirroring `renderSortButton` (`201-209`): text `badgeModeLabel(badgeMode)`; tooltip `Click to switch to ${badgeModeLabel(nextBadgeMode(badgeMode))}` (title + aria-label); `removeClasses(['ldc-badge-count','ldc-badge-initials'])`; `addClass('ldc-badge-' + badgeMode)`.
   e. `handleToggleBadgeMode()` mirroring `handleToggleSortMode` (`211-216`): set `badgeMode = nextBadgeMode(current)` → `await this.plugin.saveData(...)` → `renderBadgeButton()` → `refresh()`.
   f. `renderThemeRow` call (`484-499`): add `this.plugin.settings.badgeMode,` as last argument.
5. **styles.css**
   a. Comma-join the new button onto existing selectors at lines 65, 85, 94: `.link-dictate-co-sort-toggle, .link-dictate-co-badge-toggle { … }` (and hover/focus variants) — visual parity without duplication.
   b. One rule near `.link-dictate-co-count` (207): `.link-dictate-co-count.ldc-initials { min-width: 2ch; text-align: center; }`
   c. Skip accent-cue rule for `ldc-badge-initials` unless trivially copied from lines `100-105`; decide by eye, default skip.
6. **src/settings.ts** — intentionally untouched (no settings-tab dropdown; in-panel only, per accepted interpretation).

## initialsOf — deterministic pseudocode
```
initialsOf(name: string): string
  tokens := name.split(/\s+/) with empty strings removed    // multi-space, tabs, edges
  if tokens.length == 0: return ''
  if tokens.length >= 2:
    a := firstCodePoint(tokens[0])     // Array.from(word)[0] ?? ''
    b := firstCodePoint(tokens[1])
    return upper(a + b)                // String.prototype.toUpperCase
  pts := Array.from(tokens[0])         // code-point safe (surrogates/ é /林)
  return upper(pts.slice(0, 2).join(''))
```
Cases: `'Aline Ossett'→'AO'`; `'aline ossett'→'AO'`; `'Pemberton'→'PE'`; `'X'→'X'`; `'X Y'→'XY'`; `'Aline  Ossett'→'AO'`; `'  Aline Ossett '→'AO'`; `'林秀英'→'林秀'`; `'Émile Zola'→'ÉZ'`; `''→''`; `'   '→''`; emoji-led name keeps first code point whole.

## Test-first list (bun test; baseline 269 must grow to ~285-295)
1. **tests/display.test.ts** — new `describe('initialsOf')` with the ~12 cases above (two-word upper, lowercase→upper, single-word 2-char, 1-char word, CJK, accented É, multi-space, padded spaces, tab-sep, empty, whitespace-only, code-point safety).
2. **tests/settings.test.ts** — mirror the sortMode block (`15-48`, `264-289`):
   `DEFAULT_SETTINGS.badgeMode === 'count'`; `mergeSettings({badgeMode:'initials'})` persists; `mergeSettings({badgeMode:'garbage'}) → 'count'`; missing badgeMode keeps default; `nextBadgeMode` cycle count→initials→count; `badgeModeLabel` exact strings `'Badges: counts' / 'Badges: initials'`.
3. **tests/view-themes.test.ts** — first update every existing `renderThemeRow` call site to pass trailing `'count'` (existing assertions preserved), then add:
   - chips/spine/cards × count mode: span text = number, classes unchanged, **no title attr**, absent when `count === 0` (count-mode unchanged assertions);
   - chips/spine/cards × initials mode: text `'AO'` for base `'Aline Ossett'`; classes include theme count class + `ldc-initials`; title `'Aline Ossett'` (count 0) and `'Aline Ossett, count 3'` (count 3); badge present when `count === 0`;
   - alias row (aliases populated): badge still `'AO'` from base, not alias;
   - folder fallback: `base: ''` + `folder: 'Notes'` → `'NO'`, title `'Notes'`;
   - `base: ''` + `folder: null` → no badge (initials) / none at count 0 (count mode);
   - insert contract: `onMain` pointerdown listener still bound in both modes (mirror existing listener-contract tests).
4. No DOM harness exists for the sort button today — header button logic is covered by the settings tests; do not invent a view.ts DOM harness (parity, not a new gap).

## Delivery checklist (in order)
1. `bun test` — all green; count > 269 (expect ~285-295). Fix reds before continuing.
2. `bun run build` — `tsc -noEmit -skipLibCheck && node esbuild.config.mjs production`; zero errors.
3. `BLUEPRINT.md` — under `## Log` (line 53), insert newest-first: `### 2026-12-22 — badge toggle: counts ⇄ initials (hash)`; body lines: what (header button flips every row's badge to a per-name monogram; persisted `badgeMode`), why (narrow pane truncates names until only the number is visible); hash placeholder `(hash)`; final line `Next: user runtime verify`.
4. Commit code + tests + styles + BLUEPRINT + `research/badge-toggle-*.md`: `FEAT: badge mode toggle — counts ⇄ initials in links pane`, final line `Discord: https://discord.com/channels/1486966847810043924/1584787470950867065`; then push `origin main` immediately.
5. Run `./sendToNovelVault.sh deploy` (builds + copies `main.js`/`manifest.json`/`styles.css` to the three vaults).

## Risks & simplification traps
- **view.ts is 612 lines (already >500)** — pre-existing; do NOT split/refactor it here. Keep the diff minimal (~35 lines). A split is a separate task.
- **Count-path drift**: the count branch inside `renderBadge` must stay literally `if (row.count > 0)` with the joined legacy classes and no title — any extra breaks byte-identity and existing tests.
- **Wrong monogram source**: never the alias, the insert path, or the theme label; `row.base` then `row.folder` fallback only.
- **Missed mergeSettings guard**: garbage `badgeMode` must coerce to `'count'`; mirror sortMode exactly.
- **Do not mutate `ThemeRowModel`** or precompute in view.ts — monogram computed at render inside view-themes.
- **Scope-creep ban**: no third mode, per-theme toggle, settings-tab dropdown, or new badge class beyond marker `ldc-initials`.
- **Required trailing param**: a defaulted `badgeMode` would silently mask missed call sites/tests — keep it explicit.
- **`2ch` min-width**: min-width only (CJK monograms exceed 2ch and must grow); never add `overflow:hidden`/ellipsis to the badge.
- **Header crowding** (3 labeled buttons): sort button sets precedent; don't redesign at build time — runtime-verify feedback.

## Open Questions
- None blocking (folder-row question resolved by code read; helper home decided: display.ts).
