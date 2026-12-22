# Interpretation: theme-cycling footer button under the link list

## Restated request
User wants, as in his words, "a button at the bottom of the list of links … to switch
themes". Read: ONE footer button, placed under the link rows, that cycles the pane's
panel display theme chips → spine → cards → chips. NOT three buttons; NOT the Obsidian
app theme (dark/light); NOT per-section. Same three themes the settings-tab "Panel
theme" dropdown controls.

## What "switch themes" means here
- The thing switched is `settings.displayTheme`: 'chips' | 'spine' | 'cards', default
  'chips' (src/settings-core.ts). No new setting field — the footer and the settings
  dropdown are two controls over ONE setting.
- Row rendering is per-theme (src/view-themes.ts `renderThemeRow` + `themeListClass`,
  class added per list in `renderSection`), so a theme change requires re-rendering
  every visible section = one full refresh.
- The settings tab dropdown (src/settings.ts) stays unchanged.

## Placement decision — weighed, ONE winner

**Option A — structural footer button, last child of the pane container (after the
sections and the global empty hint), created ONCE in the constructor. ✅ RECOMMENDED.**

**Option B — footer pinned/sticky below a scrolling list. ❌ Rejected.**

Evidence from src/view.ts:
- The constructor builds permanent structure once: rootEl → header, currentSectionEl,
  sameFolderSectionEl, vaultSectionEl, emptyHintEl (lines 88–115). `refresh()` never
  empties rootEl and never recreates these; it empties/re-fills section interiors only
  (`section.empty()` at line 476) and shows/hides emptyHintEl via style (updateEmptyHint,
  lines 453–463). A constructor-built footer therefore survives every refresh, poll, and
  data-gate retry with zero extra code — exactly the emptyHint pattern.
- Data-ready gate: `this.dataGate.decide(...)` returning 'defer' makes refresh return
  EARLY (lines 362–365) before any section write. A structural footer is untouched by
  defers — the gate cannot swallow or duplicate it. (Had the footer been (re)created
  inside refresh(), each defer/retry cycle would re-run that code path; had it been
  inside a section div, `section.empty()` / disabled-section hiding would delete it.
  Option A avoids both traps by construction.)
- "Bottom of the list of links" reads as end-of-list in document flow. Sections are
  permanent slots; disabled/merged ones are only `style.display = 'none'` (lines 477–481),
  so a last-child footer naturally sits directly beneath the last visible section,
  whatever the section count or merge state — including the one-section and all-hidden
  cases.
- Sticky (B) has no anchor in the codebase: nothing in the gathered findings references
  an inner scroll container; Obsidian's leaf content scrolls as a whole. Building B
  means CSS surgery (new inner scroll region restyles all three themes), permanently
  crowds short lists with a pinned bar, and answers a want ("always visible") the user
  did not express. Higher risk, no stated benefit.

Rationale in one line: A matches the user's words, the established constructor/emptyHint
pattern, refresh semantics, and the data gate; B fights all four.

## Behavior (mirrors the shipped sort/badge toggle pattern)
- Click cycles fixed direction only: chips → spine → cards → chips (wrap-around; no
  reverse, no "off" state).
- Label + tooltip mirror `renderSortButton`/`renderBadgeButton` (view.ts lines 213–245):
  text 'Theme: chips' / 'Theme: spine' / 'Theme: cards'; tooltip & aria-label
  "Click to switch to <next>"; class `link-dictate-co-theme-toggle` plus per-mode class
  `ldc-theme-chips|spine|cards` (mirrors ldc-sort-* / ldc-badge-*). Place after the
  badge button's render call in the constructor and after emptyHintEl creation so it is
  truly last.
- New settings-core helpers beside `nextBadgeMode`/`badgeModeLabel`:
  `nextDisplayTheme(theme)` and `displayThemeButtonLabel(theme)`.
- On click (mirror `handleToggleBadgeMode`, lines 240–245): set
  `plugin.settings.displayTheme = nextDisplayTheme(...)` → `plugin.saveData(settings)`
  (immediate persist, same path as every toggle) → re-render the button label →
  `this.refresh()` FULL (default `currentOnly=false`). Never `refresh(true)`: that path
  skips the vault section (line 408) and would leave vault rows in the old theme.
- Sync with settings tab: same underlying field saved through the same save path, so the
  dropdown reflects the footer's choice when settings next renders, and a settings-tab
  edit moves the pane rows via the existing repaint path. To keep the footer's own label
  truthful after settings-tab edits, render the footer label at the top of `refresh()`
  (cheap, idempotent — same "read settings live" stance refresh already takes).

## Edge cases
1. Empty note / no links: footer still rendered — it is structural like emptyHintEl, so
   themes stay switchable before any link exists. No special-casing; sits under the
   "No links yet" hint.
2. Data-gate suppression: satisfied by constructor-only construction; verify during
   review that no footer code landed inside refresh()/renderSection.
3. Cycle direction fixed chips→spine→cards; 'chips' is the default on first open.
4. Pane with only one section / merged mode (sameFolder hidden) / all sections disabled:
   footer is independent of section count and always present.
5. `refresh(currentOnly=true)` call sites (poll/editor paths): footer unaffected; only
   the theme-click handler itself needs the full refresh.
6. Click focus loss on the editor mid-dictation: identical to the shipped header
   toggles (insert flow owns refocus); no new handling.
7. Do NOT add a second settings field; `mergeSettings` already validates displayTheme
   (pane-badge findings §4) — revalidate no more than that.

## Success criteria (user-observable in Obsidian)
1. One button reads 'Theme: <current>' at the very bottom of the link list (below the
   last visible section / empty hint), visually consistent with the header toggles.
2. Each click re-renders ALL visible sections in the next theme instantly; wraps
   cards → chips; label updates each click.
3. Choice persists across plugin reload / Obsidian restart (data.json via saveData +
   mergeSettings).
4. Settings-tab "Panel theme" dropdown shows the same value after a footer click; a
   settings-tab edit also moves pane rows (existing path) and the footer label on its
   next render.
5. Footer present and functional with zero links and with any section-visibility combo;
   never duplicated or missing after repeated refreshes / polls / data-gate retries.
6. Insert behavior, header buttons, and per-row rendering unchanged apart from the
   theme they render with.

Runtime verification:
- Open pane → click footer 1×, 2×, 3× → chips→spine→cards→chips; every section re-skins
  each time (check vault-wide section too, since its refresh is optional).
- Long list: footer after the last row. Empty note: footer still under the hint, works.
- Click footer → reload plugin → theme + label retained. Check data.json.
- Settings tab: dropdown matches footer; change it there → pane repaints, footer label
  right after next render.
- `bun test`, `bun run typecheck`, build + sendToNovelVault.sh deploy all green; add
  unit tests for nextDisplayTheme wrap + displayThemeButtonLabel strings, and a
  view-themes.test.ts-style check that footer renders once and survives a refresh.

## Risks / simplification traps
- **Footer built inside refresh()/renderSection** → duplicated on every refresh (refresh
  fires continuously) → build ONCE in the constructor as a rootEl child.
- **Footer inside a section div** → wiped by `section.empty()` / hidden sections.
- **`refresh(true)` in the toggle handler** → vault rows keep the old theme; use the
  full default refresh.
- **Inventing a new settings field** instead of reusing `displayTheme` → footer/dropdown
  split-brain; two truth sources fight in data.json.
- **Sticky-footer CSS detour**: creating an inner scroll area restyles all three themes;
  placement B was rejected — do not drift into it for spacing "niceness".
- **Label staleness after settings-tab theme edits**: render the footer label inside
  refresh().
- **Crowding / scope creep**: one compact button at the end; not a footer toolbar, no
  duplicate header controls, no third "follow settings" mode.

## Open questions / research remainder (for the build-plan pass)
1. styles.css: confirm no inner scroll container today (assumed from findings; supports
   the rejected sticky option; informs footer spacing rule). One grep of
   `.link-dictate-co-container` / list overflow.
2. Confirm `mergeSettings` already whitelists displayTheme (findings say yes; one grep
   of src/settings-core.ts lines ~90–149).
3. Exact repaint trigger after settings-tab theme change (existing events) — only
   matters for label freshness, already covered by rendering the label in refresh().
