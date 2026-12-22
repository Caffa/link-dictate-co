# Plan: theme-cycling footer button under the link list

## Context Read (verified spot-checks)
- `src/view.ts:87-115` — constructor builds pane ONCE: `rootEl` (90), `headerEl` (91) with autoOpen/sort/badge buttons (94-107), three section divs (109-111), `emptyHintEl` (112-115). `const clock: DataGateClock` starts at 116. Footer insert point = between line 115 and 116.
- `src/view.ts:213-245` — the code template: `renderSortButton()` 213-221, `handleToggleSortMode()` 223-228, `renderBadgeButton()` 230-238, `handleToggleBadgeMode()` 240-245 (set field → `saveData` → re-label → `this.refresh()` with default full flag).
- `src/view.ts:266-270` — `refresh(currentOnly = false) {` opens at 266; first statements are `const resolved = ...` (267). Data gate sits at ~362-365 (defer → early return). A call at the top of refresh() runs before/inside every gate path.
- `src/settings-core.ts:3,39,166-170` — `DisplayTheme` type, default `'chips'`, `mergeSettings` already whitelists displayTheme (garbage → `'chips'`). Badge precedent: `BADGE_MODES` 11, `nextBadgeMode` 62-68 (invalid index → default), `badgeModeLabel` 70-77.
- `styles.css:65-66,86-87,96-97` — sort/badge base, hover, focus-visible selectors to comma-join. `103/108` show the only per-mode color rules (sort-only; badge added none — precedent). styles.css is 578 lines (pre-existing >500, like view.ts).
- `src/settings.ts` — untouched; theme dropdown at 162-177 already persists via `plugin.saveData()`.
- `tests/settings.test.ts:62-91` — `describe('nextBadgeMode')` cycle+fallback (uses local `asMode` cast helper, includes `'COUNT'`, `123`, `null`, `true` cases) and `describe('badgeModeLabel')` exact strings; badge `mergeSettings` block at 329-352. Baseline `bun test` = 315.
- `BLUEPRINT.md` — `## Log` line 53; newest-first `### 2026-12-22 — title (hash)` + one paragraph + `Next: user runtime verification of (hash) — …` paragraph. Hash-swap convention: `d204d66` after `66c050e`.
- Sizes: view.ts 642 (stays unsplit), settings-core.ts 178, styles.css 578, tests/settings.test.ts 419.

## Assumptions
1. No new setting: footer cycles `settings.displayTheme`; `mergeSettings` and `src/settings.ts` receive ZERO edits (already validated at settings-core.ts:166-170).
2. Placement A binding: button is last child of `rootEl`, created once in the constructor after `emptyHintEl` (under the "No links yet" hint when it shows); never touched by `refresh()`.
3. Full refresh on click: `this.refresh()` default `currentOnly=false` — vault section re-renders too (mirrors 227/244).
4. Per-mode class `ldc-theme-*` gets NO color rules (badge precedent: classes exist, styles don't tint) — end-of-list spacing is the only new CSS.
5. `sendToNovelVault.sh` runs with no args (script ignores positional args; binding instruction).

## Helper signatures + exact cycle pseudocode (settings-core.ts, after `badgeModeLabel` line 77)
```ts
export const DISPLAY_THEMES: readonly DisplayTheme[] = ['chips', 'spine', 'cards']; // beside BADGE_MODES (line 11)

export function nextDisplayTheme(theme: DisplayTheme): DisplayTheme {
	const idx = DISPLAY_THEMES.indexOf(theme);
	if (idx === -1) {
		return 'chips';                                  // fallback mirrors nextBadgeMode's invalid→'count' (default)
	}
	return DISPLAY_THEMES[(idx + 1) % DISPLAY_THEMES.length] as DisplayTheme;
}

export function displayThemeButtonLabel(mode: DisplayTheme): string {
	switch (mode) {
		case 'spine': return 'Theme: spine';
		case 'cards': return 'Theme: cards';
		default:      return 'Theme: chips';            // covers 'chips' + any residual invalid
	}
}
```
Cycle: `'chips' → 'spine' → 'cards' → 'chips'` (wrap via modulo). Invalid input (`'CHIPS'`, numbers, null, undefined) → `'chips'` — exactly nextBadgeMode's wrong-input behavior (default, never 'off').

## Ordered Steps For minion-builder

1. **src/settings-core.ts**
   a. After `BADGE_MODES` (line 11): add `export const DISPLAY_THEMES: readonly DisplayTheme[] = ['chips', 'spine', 'cards'];`
   b. After `badgeModeLabel` (line 77): add `nextDisplayTheme` + `displayThemeButtonLabel` per the pseudocode above.
   c. Do NOT touch interface/DEFAULT_SETTINGS/mergeSettings — `displayTheme` already exists (line 24/39) and is whitelisted (166-170). Do NOT refactor mergeSettings to use DISPLAY_THEMES (surgical).

2. **src/view.ts** (imports at top: extend the `./settings-core` import brace list with `nextDisplayTheme`, `displayThemeButtonLabel`)
   a. Beside `badgeToggleEl` declaration: `private themeToggleEl!: HTMLElement;`
   b. Constructor, immediately after the `emptyHintEl` block (after line 115, before `const clock` 116) — makes it the LAST child of rootEl, after sections AND hint:
      `this.themeToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-theme-toggle' });`
      `this.themeToggleEl.addEventListener('click', () => { void this.handleToggleTheme(); });` then `this.renderThemeButton();`
   c. New `renderThemeButton()` mirroring `renderBadgeButton` (230-238), placed right after it: `const { displayTheme } = this.plugin.settings;` → `setText(displayThemeButtonLabel(displayTheme))` → tooltip `'Click to switch to ' + displayThemeButtonLabel(nextDisplayTheme(displayTheme))` as BOTH `title` and `aria-label` → `removeClasses(['ldc-theme-chips', 'ldc-theme-spine', 'ldc-theme-cards'])` → `addClass(\`ldc-theme-${displayTheme}\`)`.
   d. New `handleToggleTheme()` mirroring `handleToggleBadgeMode` (240-245), placed right after it: `this.plugin.settings.displayTheme = nextDisplayTheme(this.plugin.settings.displayTheme);` → `await this.plugin.saveData(this.plugin.settings);` → `this.renderThemeButton();` → `this.refresh();` (default full flag).
   e. `refresh()`: insert `this.renderThemeButton();` as the FIRST statement of the body — view.ts line 267, directly below `refresh(currentOnly = false): void {`, above `const resolved = ...`. Single call, idempotent; runs before the data-gate early return (~362-365) so the label never lies after a settings-tab theme change (existing repaint path triggers refresh).

3. **styles.css**
   a. Comma-join `.link-dictate-co-theme-toggle` onto the three existing sort/badge selectors: base (65-66), `:hover` (86-87), `:focus-visible` (96-97). Visual parity with zero duplication.
   b. One new rule right after the auto-open block (~line 151): `/* Theme-cycle footer button, end of the pane below sections + hint. */ .link-dictate-co-theme-toggle { margin-top: 0.75rem; margin-left: 0; }` (overrides the header-cluster `margin-left: 0.5rem` from the shared base rule). NO sticky, NO scroll-container surgery, NO per-mode color rules.
   c. Ignore the shared base rule's `margin-left: 0.5rem` drift — handled exactly by (b).

4. **src/settings.ts** and `mergeSettings` — intentionally untouched.

## Test-first list
1. **tests/settings.test.ts** (only file; no DOM harness for view.ts exists — deep review of 66c050e confirmed header/footer buttons are constructor-built):
   a. `describe('nextDisplayTheme')` mirroring the `nextBadgeMode` block (62-86): assert the full cycle `'chips'→'spine'→'cards'→'chips'` (incl. wrap-back to chips); invalid-input fallback via the local `asMode`-style cast: `asMode('numbers')`, `asMode(123)`, `asMode('CHIPS')` (case mismatch), `asMode(null)`, `asMode(true)` → all `'chips'`.
   b. `describe('displayThemeButtonLabel')` mirroring (88-91): exact strings `'Theme: chips'`, `'Theme: spine'`, `'Theme: cards'`.
   c. If `DEFAULT_SETTINGS.displayTheme === 'chips'` / mergeSettings displayTheme garbage→`'chips'` are not already asserted, add one `it` each next to the badge block (329-352); mergeSettings itself must NOT change.
   d. Per-mode class composition (`ldc-theme-*` on the button): deliberately NOT cheaply doable → runtime-verify item below, stated plainly, reviewed not unit-tested.
2. Expected: 315 → ~327 (est. +12).

**NOT unit-testable here (runtime-verify checklist):** constructor wiring (button exists as last child after hint), click cycling end-to-end, label freshness after settings-tab edit, per-mode class on the element, persistence flow, absence of duplication across refreshes/polls/gate retries. Verify once after deploy: pane → click 1×/2×/3× (all sections incl. vault re-skin, wrap cards→chips); empty note → footer under "No links yet", works; reload plugin → theme+label retained (check data.json); settings dropdown matches footer after click, and a dropdown edit repaints pane + footer label on next render; repeated refreshes/polls/gate retries never duplicate or lose the button; insert + header buttons unchanged.

## Delivery checklist (in order)
1. `bun test` — green, count > 315.
2. `bun run build` — `tsc -noEmit -skipLibCheck && node esbuild.config.mjs production`; zero errors.
3. `BLUEPRINT.md` — under `## Log` (line 53) insert ONE newest-first entry, style-matched to the 66c050e entry: `### 2026-12-22 — theme footer button cycles chips ⇄ spine ⇄ cards (hash)` + one paragraph (what/why/how, cite helpers + placement) + `Next: user runtime verification of (hash) — …` + Discord line.
4. Commit code + tests + styles + BLUEPRINT + `research/theme-footer-*.md`: `FEAT: theme footer button — cycle panel themes from the links pane`, message body ends with `Discord: https://discord.com/channels/1486966847810043924/1584787470950867065`; push `origin main` immediately.
5. Tiny follow-up DOCS commit swapping `(hash)` for the real hash (convention from d204d66: `DOCS: blueprint — theme-footer log entry hash (<hash>)`); push.
6. `./sendToNovelVault.sh` (no args) — build + copy to the three vaults.

## Risks & simplification traps → builder guardrails
- **Footer built inside refresh()/renderSection** → duplicated on every refresh/poll → build ONCE in the constructor (step 2b) and never touch it elsewhere; the refresh() hook only calls `renderThemeButton()` (label swap on the existing node), never re-creates the element.
- **Footer inside a section div** → wiped by `section.empty()` (view.ts:476) / hidden-section hiding → it MUST be a direct `rootEl` child placed after `emptyHintEl`.
- **`refresh(true)` in the click handler** → vault rows keep the old theme (refresh skips vault at ~408) → bare `this.refresh()`, exact mirror of line 244.
- **New settings field** → footer/dropdown split-brain in data.json → reuse `settings.displayTheme`; zero edits to interface/DEFAULT/mergeSettings/settings.ts.
- **Sticky/scroll CSS detour** → rejected placement B; only the one margin rule from step 3b; do not create inner scroll regions for spacing "niceness".
- **Label staleness after settings-tab theme change** → the single `renderThemeButton()` at the top of refresh() (step 2e); skip any extra event listener wiring.
- **Scope creep** → ONE compact button; no footer toolbar, no second header control, no "follow settings" mode, no per-mode color rules; count/badge/sort work untouched; view.ts (642 lines) stays unsplit with a ~30-line diff.
- **Fallback drift** → invalid input must return `'chips'` (default), mirroring `nextBadgeMode` — never `'off'`, never a throw.
