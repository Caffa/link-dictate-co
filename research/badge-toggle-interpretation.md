# Interpretation: badge toggle — counts ⇄ initials

## Restated request
The pane's left-edge indicator (currently the numeric count badge on every row) eats the
narrow row width: in some themes the target name truncates until only the number is visible.
User wants a toggle that switches every row's badge from the number to a short "monogram" of
the character's name ("Aline Ossett" → "AO"), so a truncated narrow pane still identifies the
row's character mid-dictation. Toggle flips both ways (numbers back on demand).

## What "the count badge" actually is (from src/view-themes.ts)
- Count span classes: `link-dictate-co-count` (chips), `link-dictate-co-count ldc-spine-count`
  (spine), `link-dictate-co-count ldc-card-count` (cards).
- Rendered `if (row.count > 0)` — count===0 rows currently show NO badge.
- Count sits inside `link-dictate-co-main`, which carries `bindInsert` (pointerdown insert).

## Ambiguities — resolved readings
1. **"Number count"** = the per-row count badge (own + folder combined count), all 3 themes.
2. **"Indicator by initials"** = 1–2 char monogram derived from the row's target display
   name (`ThemeRowModel.base` — same string the target span shows). NOT the alias text,
   NOT the insert target path, NOT the folder.
3. **OFF state** = binary mode, no blank state: 'initials' replaces the count; 'count'
   restores today's exact rendering. No third "nothing shown" state (scope discipline).
4. **Initials rule** (deterministic): first char of each of the first 2 whitespace words,
   uppercased. Single word → first 2 characters of the word ("Pemberton" → "PE"; CJK
   "林秀英" → "林秀"; 1-char word → that char). 2-char result preferred; 1-char fallback ok.
5. **Toggle applies globally**, all themes, all sections (one setting, not per-theme).

## Toggle UX decision — ONE primary mechanism
**In-panel header flip button** (mirror the sortMode pattern: same header row
`link-dictate-co-header`, new button beside the sort button; cycle-by-flip via
`nextBadgeMode`/`badgeModeLabel` in src/settings-core.ts, persisted in settings).
- Rationale: pane opens mid-recording; user must flip it without opening settings.
  Binary mode makes a cycle button trivial (flip).
- New plumbing names, matching existing conventions:
  `BadgeMode = 'count' | 'initials'`; field `badgeMode` (default `'count'`);
  `nextBadgeMode(m)`; `badgeModeLabel(m)` → `'Badges: counts' | 'Badges: initials'`.
- Settings-tab dropdown: NOT added (sortMode also lives in-panel only; keep scope tight).

## Edge cases the plan must address
1. **Folder-only rows**: initials derive from the row's primary label; if view.ts builds
   folder rows with empty `base`, builder must fall back to `row.folder` for the monogram
   (verify in src/view.ts — not read here).
2. **Alias rows**: monogram still from `row.base`; alias chips/pills untouched.
3. **Initial collisions** (vault-wide section, "AO"/"AO"): accepted limitation — folder span
   + remaining name text still disambiguate. Cheap recovery: set badge `title` to
   full name (+ count when >0) so hover shows it.
4. **count===0 rows**: in 'initials' mode ALWAYS render the badge when a name exists
   (initials don't depend on count). In 'count' mode keep the existing `> 0` gating untouched.
5. **Narrow-pane legibility**: initials span reuses the existing count class names (styling
   identical, styles.css ~untouched; maybe min-width 2ch). It must survive truncation the
   way the count does today.
6. **Insert behavior unchanged**: badge stays inside `link-dictate-co-main` → same
   pointerdown insert; badge itself not separately interactive.

## Success criteria (user-observable in Obsidian)
1. Header button flips badges pane-wide, all 3 themes; label shows current mode.
2. 'initials': each link row shows ≤2-char monogram of target name; numbers gone;
   truncated narrow pane still identifies the character.
3. 'count': rendering byte-identical to today.
4. Setting persists across plugin reload / Obsidian restart (data.json via mergeSettings).
5. Insert-on-tap behavior unchanged in both modes.
Runtime verify: open pane → tap header toggle → watch badges flip; narrow the left sidebar
→ names truncate, monograms remain legible; reload plugin → mode retained;
hover monogram → tooltip full name.

## Risks / simplification traps
- **Inventing a new badge class + duplicate CSS**: reuse `link-dictate-co-count` classes
  for the initials span; only text changes.
- **Forgetting mergeSettings validation**: `badgeMode` must be whitelisted like `sortMode`,
  default `'count'` on garbage input; add to `LinkDictateCoSettings` + `DEFAULT_SETTINGS`.
- **Deriving from alias or path instead of `base`**: wrong row identity for alias rows.
- **Mutating/extending ThemeRowModel** instead of computing at render: prefer pure helper
  `initialsOf(name: string): string` in src/view-themes.ts (directly unit-testable in
  tests/view-themes.test.ts); plumb `badgeMode` into renderers via a param like `theme`.
- **Adding a third mode / per-theme toggle**: spec is binary + global; don't speculate.
- **Touching count-mode gating**: 'count' path must remain exactly as-is (surgical).

## Research questions (code, not web)
1. How does src/view.ts populate `ThemeRowModel.base` for folder-only rows (empty vs
   folder name) and how does the header row construct its buttons (exact class names)?
2. Exact header toggle-button markup/label convention in src/view.ts to mirror.
