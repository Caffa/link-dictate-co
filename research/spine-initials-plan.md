# Plan: spine-only initials (monogram in the name slot) + badge toggle moved to the footer

## Context Read (verified spot-checks)
- `src/view-themes.ts` (191 lines): `renderThemeRow` 20-42 threads `badgeMode` into all three renderers; `renderBadge` 85-102 (count branch 99-101 = today's exact shape; initials branch 91-98); chips badge call 120, spine call 153, cards call 183; spine name span 145-148 (`ldc-spine-name`, text `row.base`), folder span 150-152, alias pills 156-161.
- `src/view.ts`: header badge creation 106-110; `renderBadgeButton` 238-246; `handleToggleBadgeMode` 248-253 (already full `this.refresh()`); `refresh()` opens at 291 with `this.renderThemeButton();` first at 292; footer theme button 119-123 (last rootEl child); `renderThemeRow` call 539-555 (badgeMode trailing at 554). 668 lines — stays unsplit.
- `styles.css`: shared toggle base/hover/focus 65-103 (badge already comma-joined); **theme footer rule 156-160: `margin-top: 0.75rem; margin-left: 0;`**; dead initials rule 226-229 `.link-dictate-co-count.ldc-initials`; spine name clip 445-454; spine badge 466-475. Container is a plain block (line 5-7) — footer buttons are inline-flex siblings.
- `src/settings-core.ts`: `BadgeMode`/`BADGE_MODES` 9-11; `nextBadgeMode` 64-70; `badgeModeLabel` 72-79 (literal `'Badges: initials'` / `'Badges: counts'`).
- `tests/view-themes.test.ts`: count describe 245-268 (7 tests); initials describe 270-326 (11 tests: 6 loop + 5 independent; the 4 chips/cards loop + 4 chips/cards independent + 1 spine-badge-fallback = the 9 to reshape); insert-contract describe 328-338 (6 tests, `count: 0` fixtures); helpers `renderTheme` / `findFirst` / `LEGACY_COUNT_CLASSES`.
- Baseline: `bun test` 319 pass; git log FEAT→DOCS-hash-swap convention; `sendToNovelVault.sh` runs `bun run build` itself and takes no args (verified head).

## Footer Reconciliation (decided)
**Stacked: the badge button sits directly ABOVE `themeToggleEl`; `themeToggleEl` stays the LAST structural child.** Justified: (1) the user's words anchor the theme button as the pattern ("below, like the change theme button") — the badge control is spine-conditional while theme is the constant bottom control, so conditional sits above, permanent sits at the very end, preserving the settled 24cd856 "theme = last child" layout and its CSS; (2) the badge joins the theme button's own footer margin convention (same `margin-top: 0.75rem; margin-left: 0` values, left-aligned pill), reusing the shared base sizing lines 65-85 with zero theme-rule edits; (3) no wrapper: `display: block` gives the badge its own line and Chromium buttons shrink-wrap to content, so it looks exactly like the theme pill; (4) hide state (`display: none`) leaves the footer byte-identical to today; (5) stack degrades safely in a narrow pane (no side-by-side wrap) — narrow panes are this feature's whole reason.

## Assumptions
1. Spine badge slot is count-only in BOTH modes (count>0 → number, no title; count 0 → nothing) — the badge slot never monograms; the monogram lives in the name span. The badge-mode "initials" branch in `renderBadge` therefore has no remaining caller → helper is deleted, count spans revert inline (exact pre-badge-feature bytes).
2. `badgeMode` stays one global persisted setting; theme switches never write it; `settings-core.ts`/`src/settings.ts` get zero edits.
3. Required trailing `badgeMode` param on `renderThemeRow`/`renderSpineRow` stays (see steps 2a/3d for why).

## Ordered Steps For minion-builder

1. **src/view-themes.ts**
   a. `renderChipsRow` / `renderCardsRow`: remove the trailing `badgeMode` param from signature and from `renderChipsRow` calls inside `renderThemeRow` (27-41: chips/spine/default updated accordingly, spine alone keeps `badgeMode`). Replace chip badge call (120) with the exact legacy inline: `if (row.count > 0) main.createSpan({ cls: 'link-dictate-co-count', text: String(row.count) });`; cards call (183) with `... cls: 'link-dictate-co-count ldc-card-count', ...`. **Byte-identity contract: no classes added, no title, no "improvements".**
   b. `renderSpineRow` (badge slot, replaces 153): `if (row.count > 0) main.createSpan({ cls: 'link-dictate-co-count ldc-spine-count', text: String(row.count) });`
   c. Name span (replaces 145-148):
      ```ts
      const mono = badgeMode === 'initials' ? initialsOf(row.base) : '';
      const useInitials = mono !== '';
      const targetSpan = main.createSpan({
        cls: 'link-dictate-co-target ldc-spine-name',
        text: useInitials ? mono : row.base,
      });
      if (useInitials) {
        targetSpan.setAttr('title', row.base);
      }
      applyTextColor(targetSpan, row.accent);
      ```
      Title = full name, NO `, count N` (the real number sits beside it). `initiatsOf('')` = '' ⇒ `useInitials` false for empty base → empty span, no title, **no folder fallback in the name slot** (folder span stays collision-only at 150-152). Monogram always from `row.base`, never alias.
   d. Delete `renderBadge` and its comment (82-102); update the file-head comment if it references both modes generically (chips/cards are count-only now; initials is spine-only). Keep imports `initialsOf` and `BadgeMode` (both still used). File shrinks ~166 lines.
   e. Why the param survives: view.ts:554 and all 24+ test call sites already pass it (zero call-site churn), the spine name behavior IS settings-driven, and the required trailing param keeps missed call sites loud.
2. **src/view.ts** (~±12 lines)
   a. Delete header creation 106-110 (`badgeToggleEl` assignment + listener + `this.renderBadgeButton();`). `renderAutoOpenButton()` (111) stays.
   b. Constructor, between the `emptyHintEl` block (115-118) and the theme block (119): `this.badgeToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-badge-toggle' });` + click listener → `void this.handleToggleBadgeMode();` + `this.renderBadgeButton();`. Document order: … emptyHintEl → **badge** → theme (last).
   c. `renderBadgeButton()` (238-246): insert FIRST:
      `this.badgeToggleEl.style.display = this.plugin.settings.displayTheme === 'spine' ? '' : 'none';` — label/tooltip/aria/`ldc-badge-*` class lines unchanged.
   d. `handleToggleBadgeMode()` (248-253): untouched (already targets `this.badgeToggleEl` = footer node, already full `refresh()`).
   e. `refresh()` (292): becomes `this.renderBadgeButton();\nthis.renderThemeButton();` — both label AND visibility re-render at one hook, before the data-gate return; covers footer click, settings-tab edit, reload, gate defer. Never build the button here.
   f. Grep contract after build: `badge-toggle` → view.ts creation (~119) + styles.css 66/88/99/new footer rule only; `renderBadge` src → 0 matches; `ldc-initials` src+styles → 0 matches.
3. **styles.css**
   a. Shared base/hover/focus selectors 65-67 / 88 / 99: **no change** (class-based; the element is already listed).
   b. New rule immediately after the theme rule (after line 160):
      ```css
      /* Badge-mode toggle: spine-only, stacked above the theme button. */
      .link-dictate-co-badge-toggle {
        margin-top: 0.75rem;
        margin-left: 0;
        display: block;
      }
      ```
      Later in file ⇒ wins over the base rule's `margin-left: 0.5rem` / `inline-flex` (`style.display = ''` computes to `block` from here; `none` hides outright). Vertical rhythm: badge↔theme gap = theme's own `margin-top: 0.75rem`.
   c. Theme rule 156-160: **untouched, verified byte-identical.**
   d. Delete dead rule 226-229 (`.link-dictate-co-count.ldc-initials …`) — its last user is gone in this same change.
4. **src/settings-core.ts / src/settings.ts** — **expected NO changes, verified**: `badgeModeLabel` strings at 72-79 are the persisted labels; `BadgeMode`/`BADGE_MODES`/DEFAULT/`mergeSettings` untouched; no new field. Both files end the task git-clean.

## Spine+initials exact row contract
| Element (class) | text | title |
|---|---|---|
| name span `ldc-spine-name` | `initialsOf(row.base)` (≤2 chars, vertical) | full `row.base` (no `, count N`) |
| badge span `link-dictate-co-count ldc-spine-count` | `String(count)` iff count > 0; else absent | none, ever |
| folder span `ldc-spine-folder` (collision rows only) | `row.folder` | none (unchanged) |
| alias pills `ldc-chip ldc-spine-pill` | alias (unchanged) | unchanged |

Rows: `base 'Aline Ossett' count 3` → AO / title full / badge `3`; `count 0` → AO / title / **no badge**; `base '' folder 'Notes'` → name empty, no title, folder `Notes`, no badge; `base '' folder null count 2` → name empty, no badge; `base + folder count 1` → AO from **base** + folder + badge `1`. Spine+count and all chips/cards rows: byte-identical to today.

## Test-first list (bun test; baseline 319 → 320, must be ≥ 319)
1. `tests/view-themes.test.ts` count describe 245-268 (7): UNTOUCHED.
2. Insert-contract describe 328-338 (6): UNTOUCHED (count-0 fixtures don't affect listener counts; spine × initials still renders).
3. Initials describe reshape (270-326), same helper style (`findFirst(list, 'ldc-spine-name')` for spine):
   - Loop monogram tests (272-279): chips + cards iterations → always-counts: badge text `'3'`, `cls === LEGACY_COUNT_CLASSES[theme]` (no `ldc-initials`), no title; spine iteration → name span text `'AO'`, title `'Aline Ossett'`, badge span `'3'` with legacy spine classes.
   - Loop count-0 (281-287): chips + cards → `findFirst(… 'link-dictate-co-count')` undefined; spine → name `'AO'` + title `'Aline Ossett'`, badge undefined **(count-0 monogram case)**.
   - 290-294 → rewrite: `chips × initials count 7` → badge text `'7'` (badgeMode ignored).
   - 296-305 → theme → `'spine'`: aliases populated, badge `'1'`, name span `'AO'` from base, title full.
   - 307-313 → rewrite **(empty-base, no monogram)**: spine, `base: '' folder 'Notes' count 0` → badge undefined, name text `''` + no title, folder span text `'Notes'`, nothing else moved.
   - 315-320 → rewrite: cards × initials → badge `'2'`, no title.
   - 322-325 → rename: `chips initials: empty-name row still shows the count` → badge text `'4'`, no title.
   - ADD 1: `spine initials: folder-collision row takes the monogram from base` → `base 'Aline Ossett' folder 'Notes' count 1` → name `'AO'` + title full, folder `'Notes'`, badge `'1'`.
4. `tests/settings.test.ts` — zero edits (badgeMode strings 94-95 + mergeSettings 369-394 already assert today's contract).

## Runtime-verify (explicitly NOT unit-tested, no view.ts DOM harness exists)
After `./sendToNovelVault.sh`, open the pane: (1) chips → header has status/dots/auto-open/sort ONLY, footer = theme button alone; (2) cycle to spine → pill-stacked badge button appears above theme, styled like it; (3) click badge → monograms replace names (vertical, ≤2 chars), hover = full name, numbers stay in badges, count-0 rows = monogram only; (4) click again → names restored; (5) cycle to chips → button vanishes, numbers always; back to spine → initials view returns with no setting writes; (6) cycle themes repeatedly + polls/gate retries → exactly one badge button ever; (7) plugin reload / Obsidian restart → `badgeMode` + `displayTheme` both retained (check `data.json`); (8) narrow pane → monogram legible, clipped at 12em, footer stack clean; (9) click monogram row → insert fires, alias pills insert; (10) settings-tab theme dropdown edit → next render updates badge visibility.

## Delivery checklist (in order)
1. `bun test` — green, **320** (≥ 319; the only net +1 is the spine folder-collision test; consolidation is 1:1, nothing dropped).
2. `bun run build` — `tsc -noEmit -skipLibCheck && node esbuild.config.mjs production`; zero errors.
3. `BLUEPRINT.md` — under `## Log` (line 55 area), ONE newest-first entry: `### 2026-12-22 — spine-only initials + footer badge toggle (hash)` + one paragraph (what/why/how: badgeMode scoped to spine via the name-slot swap; chips/cards always counts; header button deleted → constructor footer button above theme, `display` toggled in the one refresh() hook) + `Next: user runtime verification of (hash) — …` line.
4. Commit code + tests + styles + BLUEPRINT + `research/spine-initials-*.md`: `FEAT: spine-only initials + footer badge toggle in links pane` (FEAT — user-observable behavior changes; not REFACTOR) ending with `Discord: https://discord.com/channels/1486966847810043924/1584787470950867065`; push `origin main` immediately.
5. DOCS commit swapping `(hash)` → real hash: `DOCS: blueprint — spine-initials log entry hash (<hash>)`; push.
6. `./sendToNovelVault.sh` (no args; it runs the build itself and copies to the three vaults).

## Risks & simplification traps
- **Chips/cards drift**: inline count span exactly as legacy (same classes, `count > 0` gate, no title, no marker); badgeMode never reaches those renderers — the rewrite tests assert exact `cls` equality so drift is loud.
- **Footer duplication**: build the button ONCE in the constructor; `refresh()` only calls `renderBadgeButton()` on the existing node — never create elements inside `refresh()`/`renderSection()` (sections empty every poll).
- **Theme rule drift**: do not "re-balance" `.link-dictate-co-theme-toggle` 156-160; the badge rule's position after it is what makes stacking work.
- **`refresh(true)` in handlers** would skip the vault section — handlers keep bare `this.refresh()` (existing 252/269 already do).
- **Scope creep bans**: no new settings field, no per-theme badge setting, no toolbar wrapper, no `<br>`, no new span class for the monogram, no style changes to spine name/badge rules; view.ts stays unsplit; do not touch `initialsOf`.
- **Dead code**: `renderBadge`, its initials branch, and the `ldc-initials` CSS rule must be fully removed in this same commit (their last caller/user disappears here) — no speculative keeping "for later".
