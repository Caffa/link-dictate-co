# Theme Footer Findings

## 1. src/view.ts pane structure
In the constructor (lines 87-115):
- `rootEl` is created as a div with class `link-dictate-co-container`.
- `headerEl` is created inside `rootEl` (line 91).
- Header buttons (`autoOpenToggleEl`, `sortToggleEl`, `badgeToggleEl`) are appended to `headerEl` (lines 94-107).
- Section containers (`currentSectionEl`, `sameFolderSectionEl`, `vaultSectionEl`) are appended directly to `rootEl` (lines 109-111).
- `emptyHintEl` is appended to `rootEl` (lines 112-115).
No footer element exists in the constructor.

In `refresh()` (lines 266-423):
- The method empties and rebuilds the section elements (`currentSectionEl`, `sameFolderSectionEl`, `vaultSectionEl`) via `renderSection()` which calls `section.empty()` (line 476) and rebuilds content.
- The `headerEl` and its buttons are **not** touched by `refresh()`; they persist.
- The `emptyHintEl` is updated via `updateEmptyHint()` (line 422) which only toggles its display.
Thus, any footer button appended to `rootEl` **after** the sections but **before** `emptyHintEl` would be visually last when the hint is hidden, and would be preserved across `refresh()` calls if we avoid emptying it. To preserve it, we should either:
  - Create it once in the constructor and never empty it, or
  - Rebuild it in `refresh()` after rebuilding sections but before updating the hint.

The ideal insertion point is after the last section (`vaultSectionEl`) and before `emptyHintEl` in the DOM order, so it appears at the bottom of the list when sections are collapsed/hidden.

## 2. The data-ready gate path
The data-ready gate is implemented via `this.dataGate.decide()` (line 362). If the decision is `'defer'`, `refresh()` returns early (line 364), skipping all rendering logic after that point.

If a footer button were built at the top of `refresh()` (before the gate check), it would still be rendered even when data is not ready because the gate only skips the section rendering and hint update, not the entire function. However, any DOM manipulation that depends on data (like section content) would be skipped. Since the footer button is independent of data, building it before the gate is safe and it will appear regardless of data readiness.

But note: the gate does not cause the function to return until after the section rendering and hint update are attempted. Actually, looking at lines 362-365:
```ts
const decision = this.dataGate.decide(isDataReady(readPaths, probe), readPaths, () => this.refresh(currentOnly));
if (decision === 'defer') {
    return;
}
```
So if `decision === 'defer'`, the function returns immediately, skipping everything after the gate check, including the section rendering and hint update. Therefore, if we build the footer button **before** the gate check, it will still be executed on a defer because the return happens after the gate check. However, if we build it after the gate check, it will be skipped on defer.

To mirror the header buttons (which are built in the constructor and only updated via dedicated render functions that are called independently of data readiness), the footer button should be:
- Created once in the constructor (so it exists regardless of data state).
- Updated via a dedicated render function (e.g., `renderThemeFooterButton()`) that can be called from `refresh()` after the gate check, or from event handlers that change settings.

Alternatively, we can build it in the constructor and only update its label/icon when needed, similar to the header buttons.

## 3. Empty/states
When the tracked note has no links or is unsaved/empty:
- The section titles are still rendered (via `section.createDiv({ cls: 'link-dictate-co-section-title', text: title })` in `renderSection()` line 482-485) if the section is enabled.
- If a section has no rows, an empty div with text "No links available" is appended to the section's list (lines 490-494).
- The `emptyHintEl` (global hint) is shown when there are no sections enabled OR when all enabled sections have no links (see `updateEmptyHint()` lines 453-462). Specifically, it is displayed (`style.display = ''`) when `enabledSections > 0 && !hasLinks`.
Thus, below the section titles (and their "No links available" messages), the footer button would appear if placed after the sections but before the hint, because the hint is only shown when there are no links and at least one section is enabled. If we place the footer after the hint, it would be pushed down by the hint when visible.

## 4. Theme helper surface
In `src/settings-core.ts`:
- There is a `displayTheme` field in `LinkDictateCoSettings` (line 24) with default `'chips'` (line 39).
- Validation occurs in `mergeSettings()` (lines 166-170): only accepts `'chips'`, `'spine'`, or `'cards'`; defaults to `'chips'` on invalid.
- There is **no** theme cycle/label helper like `nextBadgeMode`/`badgeModeLabel` for `displayTheme`. Only the raw field and validation exist.

In `src/settings.ts` (not shown in the provided excerpts but referenced in pane-badge-findings.md), the theme dropdown handler presumably calls `plugin.saveData()` and then triggers a re-render. Based on the pattern for other settings, it would update `plugin.settings.displayTheme` and call `this.refresh()` to reapply the theme to the list (since `themeListClass` is used in `renderSection()` line 488).

## 5. CSS
Existing pane button styles (sort/badge/auto-open toggles) are defined in:
- `.link-dictate-co-sort-toggle`, `.link-dictate-co-badge-toggle` (lines 65-111)
- `.link-dictate-co-auto-open-toggle` (lines 114-151)
Shared base: form-field background, hairline border, accent-tinted hover, focus outline.

Pane layout containers:
- Sections are direct children of `rootEl` (flex container? no, `rootEl` is just a div; sections are block elements with margin-top via `.link-dictate-co-section + .link-dictate-co-section` (line 9-11).
- Each section contains a `.link-dictate-co-list` (lines 153-157) which is a flex column (`flex-direction: column; gap: 0.25rem`).
- Thus, the list of rows inside each section is vertically stacked with a gap.
- There is no explicit max-height or overflow on the sections or container; the panel sizes to content and is constrained by the pane height.

Full-width button styles: none exist in the current CSS. The closest is `.ldc-theme-cards .ldc-card-btn` (lines 560-571) which is width: 100% inside cards, but that's an alias button, not a header/footer button.

## 6. Baseline verification
- `bun test`: 315 pass, 0 fail (see output above).
- `bun run typecheck`: exits cleanly (no output).
- `git status`: clean working directory (no modifications), untracked research files present.
- `git log -3 --oneline`: HEAD is d204d66 (matches expectation).

### ThemeRowModel/theme renderers
The `renderThemeRow` function (src/view-themes.ts line 20) accepts the theme as a parameter (`theme: DisplayTheme`). It is invoked in `renderSection()` (src/view.ts line 513-528) with `this.plugin.settings.displayTheme` passed as the theme argument. Therefore, the theme is passed per call, and the renderer switches on that value to delegate to the theme-specific function.