# Spine Initials Findings

## 1. Spine row anatomy
**src/view-themes.ts:135-162** (renderSpineRow):
- Builds elements in order:
  1. `rowEl`: `<div class="link-dictate-co-row ldc-spine-row">`
  2. Applies row state (fromCurrent, accent)
  3. `main`: `<div class="link-dictate-co-main ldc-spine">`
  4. `targetSpan`: `<span class="link-dictate-co-target ldc-spine-name" text=row.base>` → **this is the element whose TEXT would be swapped to render the monogram**
  5. Applies text color to targetSpan
  6. If `row.folder`: `<span class="ldc-spine-folder" text=row.folder>`
  7. `renderBadge(main, row, ['link-dictate-co-count', 'ldc-spine-count'], badgeMode)`
  8. `bindInsert(main, handlers.onMain)`
  9. `col`: `<div class="ldc-spine-col">`
  10. For each alias: `<button class="ldc-chip ldc-spine-pill" text=alias>` with text color and alias insert binding

## 2. Other themes' badge branch
**src/view-themes.ts**:
- Chips (105-132): badge classes `['link-dictate-co-count']`
- Cards (165-191): badge classes `['link-dictate-co-count', 'ldc-card-count']`
Both themes place the badge inside `.link-dictate-co-main` after target and folder (if present). 
CSS positioning:
  - Chips: `.ldc-theme-chips .ldc-chip-hd .link-dictate-co-count { margin-left: auto; }` (right-aligned)
  - Cards: `.ldc-theme-cards .ldc-card-count { margin-left: auto; }` (right-aligned)
No per-theme count-position quirks that would make 'always counts' a no-op; the `margin-left: auto` already positions the count correctly. Forcing chips/cards to always show count (ignoring badgeMode) would only change the badge rendering from initials→count when badgeMode='initials', preserving layout.

## 3. Badge header button (current)
**src/view.ts**:
- Construction (94-110): 
  - `this.sortToggleEl` created first (lines 94-98)
  - `this.badgeToggleEl = headerEl.createEl('button', { cls: 'link-dictate-co-badge-toggle' })` (line 106)
  - Click listener → `this.handleToggleBadgeMode()` (lines 107-109)
  - `this.renderBadgeButton()` (line 110)
- `renderBadgeButton()` (238-246): sets text/tooltip/aria-label, updates `ldc-badge-*` classes
- `handleToggleBadgeMode()` (248-253): updates `plugin.settings.badgeMode`, saves, re-renders button, calls `this.refresh()`
- In `refresh()` (291+): first statement is `this.renderThemeButton()` (line 292); no direct badge button update
Currently located in `headerEl` (header). Must move to footer area (after `emptyHintEl`, near `themeToggleEl` ~lines 119-123) and be visible **only** when `settings.displayTheme === 'spine'`.

## 4. Theme footer button
**src/view.ts**:
- Constructor (115-123): 
  - `this.emptyHintEl` (lines 115-118)
  - `this.themeToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-theme-toggle' })` (line 119-120)
  - Click listener → `this.handleToggleTheme()` (lines 121-122)
  - `this.renderThemeButton()` (line 123)
- `renderThemeButton()` (255-263): 
  - Sets text via `displayThemeButtonLabel(displayTheme)`
  - Tooltip/aria-label via `nextDisplayTheme(displayTheme)`
  - Removes `ldc-theme-*` classes, adds `ldc-theme-${displayTheme}`
For a second footer button (badge toggle) to look intentional:
  - Place after `themeToggleEl` (or before) in DOM order
  - Both share `display: inline-flex` (from base styles) → will appear inline if space allows
  - Should adopt footer spacing/margin treatment: `margin-top: 0.75rem; margin-left: 0;` (like `.link-dictate-co-theme-toggle` at lines 157-160) to align with theme toggle and avoid header sizing (`margin-left: 0.5rem`)
Visibility update pattern: mirror `renderThemeButton()` – create `renderBadgeToggleButton()` that sets `style.display = 'none'` when `displayTheme !== 'spine'`, or toggles a visibility class.

## 5. Impacted tests
**tests/view-themes.test.ts** (+24 badge tests):
- Count-mode assertions (should stay): 
  - `describe('renderThemeRow badge mode: count (legacy)')` (lines 245-268): 7 tests (3 themes × 2 + 1 independent)
  - `describe('renderThemeRow insert contract across badge modes')` (lines 328-337): 6 tests (3 themes × 2 badge modes)
  - Total asserting count behavior: 13 tests (unchanged)
- Initials mode assertions in chips/cards (must become spine-only / replaced-name semantics):
  - `describe('renderThemeRow badge mode: initials')` (lines 270-326): 11 tests total
    - For chips and cards themes: each has 2 base tests (count>0 and count=0 monogram rendering) → 4 tests
    - Plus 5 independent initials tests (lines 290-326) that use chips as default theme → all 5 implicitly test chips
    - **Total asserting initials in chips/cards: 9 tests** – these must be updated to reflect spine-only behavior (or removed if chips/cards always show count)
- Spine-specific name-swap assertions (how harness inspects name span text):
  - Current badge tests inspect `link-dictate-co-count` span text/classes/title
  - For spine+initials mode (name replacement): harness would inspect `ldc-spine-name` span text (instead of a badge span)
  - Example assertion: 
    ```ts
    const nameSpan = findFirst(list, 'ldc-spine-name');
    expect(nameSpan?.text).toBe('AO'); // monogram
    expect(nameSpan?.title).toBe('Aline Ossett, count 3'); // if count>0
    ```
**tests/settings.test.ts** badge block:
- `badgeModeLabel` strings: `'Badges: counts'` / `'Badges: initials'` (lines 94-95) – **do not change**; label remains same despite visibility restriction to spine theme
- `mergeSettings` badgeMode validation/defaults (lines 369-394) – unchanged

## 6. styles.css
- Spine-specific badge/name:
  - `.ldc-theme-spine .ldc-spine-count` (lines 466-475): padded, rounded, tinted background
  - `.ldc-theme-spine .ldc-spine-name` (lines 445-454): `writing-mode: vertical-rl; text-orientation: mixed; overflow: hidden; max-height: 12em` (clips vertically, no ellipsis)
- Badge button styles (current): 
  - Shared with sort/theme toggles: `.link-dictate-co-sort-toggle, .link-dictate-co-badge-toggle, .link-dictate-co-theme-toggle` (lines 65-74): `flex: none; margin-left: 0.5rem; ... display: inline-flex;`
  - Hover/focus variants (lines 88-99, 100-111)
- After moving to footer: 
  - Should adopt footer spacing like `.link-dictate-co-theme-toggle` (lines 157-160): `margin-top: 0.75rem; margin-left: 0;` 
  - Keep base sizing (`font-size: var(--font-ui-smaller)`) and inline-flex display to sit beside theme toggle
- Spine name-truncation: 
  - Vertical overflow clipping via `overflow: hidden; max-height: 12em` (no ellipsis); name-swap must respect this clipping boundary

## 7. Baseline
- `bun test`: 319 pass, 0 fail, 550 expect() calls
- `bun run typecheck`: no output (clean)
- `git log -2 --oneline`: 
  - 6a45ab8 DOCS: blueprint — theme-footer log entry hash (24cd856)
  - 24cd856 FEAT: theme footer button — cycle panel themes from the links pane
- `git status`: 
  - On branch main, up to date with origin/main
  - Untracked files: Map-Of-Project.md, research/link-dictate-co-insert-behavior.md, research/pane-badge-findings.md, research/pane-gating-recon.md
  - No modifications to tracked files (clean-ish)
