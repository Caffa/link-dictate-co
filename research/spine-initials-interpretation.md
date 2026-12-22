# Interpretation: initials become a spine-only name replacement; badge toggle moves to the footer

## Restated request
Today the BADGE toggle (header) switches the count badge between a number and a monogram in
ALL THREE themes (renderBadge in src/view-themes.ts is consulted by chips/spine/cards). The
user wants that behavior scoped to the SPINE theme only:

1. **Chips and cards always render number badges** — exactly today's 'count' output — and
   completely ignore the persisted badgeMode, even when it is 'initials'.
2. **In spine + initials, the monogram REPLACES the row's name text**, it does not take the
   badge slot. Both remain: monogram in the name slot, number badge in its badge slot
   ("you don't need both the name and the initials" → the name text is what gets dropped).
3. **The badge toggle button moves from the header to the footer** (like the theme button)
   and is visible ONLY while displayTheme === 'spine'; it disappears entirely in chips/cards.

The setting itself stays a single global `badgeMode` ('count' | 'initials', default 'count');
what changes is which theme acts on it and where the control lives.

## Current code shape (inspected)
- Header buttons (view.ts constructor): statusEl, sentLinksEl, autoOpen, sort badge — plus
  `badgeToggleEl` (`link-dictate-co-badge-toggle`, lines 106–110, render 238–246, handler
  248–253). Theme button is a rootEl child AFTER emptyHintEl (lines 119–123), label re-rendered
  first statement of refresh() (line 292).
- renderBadge (view-themes.ts 85–102): 'initials' → `initialsOf(row.base || row.folder || '')`
  span with `+ ' ldc-initials'`, title `${name}, count N`, always when a name exists
  (independent of count); 'count' → number `if (row.count > 0)`, no title.
- Spine row (135–162): main(ldc-spine) = name span `link-dictate-co-target ldc-spine-name`
  text row.base (CSS makes it vertical: `writing-mode: vertical-rl`, styles.css 445–457) →
  optional folder span `ldc-spine-folder` (only on basename collisions) → badge span
  `link-dictate-co-count ldc-spine-count`; then `ldc-spine-col` with alias pills. Badge CSS
  has no `:empty` name-hiding rule anywhere — an empty base simply renders an empty span.
- view.ts renderSection passes `this.plugin.settings.badgeMode` to renderThemeRow (line 554),
  which currently threads it into all three theme renderers.

## Decisions

### 1. badgeMode becomes spine-only
- Only `renderSpineRow` consults badgeMode. Chips and cards render the count branch
  unconditionally — byte-identical to today's 'count' output (same classes, same
  `count > 0` gating, no title). The `default:` fallback (→ chips) also renders counts.
- Cleanest guarantee of byte-identity: route the badgeMode param ONLY to renderSpineRow;
  chips/cards renderers never see it (renderBadge's count branch is already exactly
  today's chips behavior).

### 2. Footer badge button — placement, visibility, updates
- **Placement (ONE recommendation): standalone stacked button directly ABOVE the theme
  button**, i.e. document order … emptyHintEl → badge button → theme button; theme stays
  the LAST structural child. Rationale: (a) the shipped theme-footer decision fixed
  "theme = last child after emptyHint"; preserving that avoids re-opening a settled
  layout and its CSS comment/margins; (b) theme is the constant control and the one that
  governs whether the badge control may exist — anchoring the conditional one above it
  keeps "bottom-most = theme" muscle memory; (c) both being plain block buttons reuses
  the existing footer-button styling, no flex wrapper needed.
- Build ONCE in the constructor as a rootEl sibling of themeToggleEl (never inside
  refresh()/renderSection — sections get emptied, refresh fires every poll/gate retry).
  Class naming mirrors the theme button convention (footer sibling of
  `link-dictate-co-theme-toggle`); label text stays `badgeModeLabel` →
  'Badges: counts' | 'Badges: initials'; tooltip/aria "Click to switch to <next>".
- **Visibility: `style.display` toggled — shown only when displayTheme === 'spine'**
  (hidden otherwise), the same mechanism sections/emptyHint use.
- **Single update point: render label AND visibility at the top of refresh(), beside the
  existing renderThemeButton() call (line 292).** This covers footer theme clicks
  (handleToggleTheme → refresh), settings-tab theme edits (existing repaint path →
  refresh), and plugin reload (onOpen → refresh). Handler itself mirrors the theme
  pattern: nextBadgeMode → saveData → render → FULL refresh (never refresh(true)).
- styles.css: header group selectors (lines 66–100) are class-based and keep working for
  the moved element; the footer badge button needs the same top-margin treatment the
  theme button has (plan-phase: adjust the `.link-dictate-co-theme-toggle { margin-top }`
  assumption that theme is the first footer control).

### 3. Spine + initials semantics (precise row content)
When displayTheme === 'spine' AND badgeMode === 'initials', the row's DOM shape is
IDENTICAL to today's spine row; only the name span's text/title differ:
- **Name slot** (`ldc-spine-name`, still vertical): text = `initialsOf(row.base)` instead of
  row.base; carries `title` = the full name that was replaced. Monogram derives from the
  same string the name span shows today (post-filter-trim base) — NOT alias text, NOT
  the insert path. It does not need a new element or class: same span, swapped text.
- **Count badge slot unchanged**: `link-dictate-co-count ldc-spine-count` number when
  count > 0, count===0 → nothing, no title. So spine+initials shows BOTH monogram
  (name slot) and number (badge slot) — count===0 rows show only the monogram
  (it doesn't depend on count, same rule as today's initials mode).
- **Folder span**: unchanged (collision-only folder shown as today). Monogram still comes
  from row.base even when a folder span displays alongside it.
- **Empty base** (only reachable via filter trimming the whole basename): there is no name
  to monogram — keep today's empty-name behavior (name span empty, no title, folder/count
  spans as usual). Do NOT import renderBadge's `|| row.folder` badge-slot fallback into
  the name slot; it would duplicate the folder text as name. Monogram only when a name
  exists (mirrors the mono==='' early return).
- **Alias pills** (ldc-spine-col): unchanged.
- **Tooltip**: monogram title = full name ONLY (drop today's `, count N` suffix — the real
  number sits next to it). Count badge stays title-less.
- **Insert behavior unchanged**: the name span lives inside `link-dictate-co-main`, which
  carries bindInsert — monogram-in-name-slot keeps the same pointerdown insert.
- Spine + 'count': byte-identical to today's spine (no monogram, no title anywhere).

### 4. badgeMode persistence across theme switches
Never touched by theme changes. Switching spine → chips leaves badgeMode as-is; chips
simply ignores it (numbers always). Switching back to spine with badgeMode === 'initials'
restores the initials view with zero setting writes. The settings tab (if it ever surfaces
badgeMode) stays the second truth source via the existing mergeSettings validation — no
new field, no per-theme badge setting.

### 5. Header badge button fully removed
- Delete the header creation block (view.ts 106–110) and any header-order assumption;
  `badgeToggleEl` construction moves to the footer spot (retarget the existing
  renderBadgeButton / handleToggleBadgeMode at the new element — methods stay).
- No header remnant: after the change the header holds exactly status, sent-link dots,
  auto-open, sort. Grep 'badge-toggle' should match only the footer creation + shared
  CSS class selectors. Tests referencing the header badge button need updating
  (plan-phase: sweep tests for 'link-dictate-co-badge-toggle' placement assumptions).

## Success criteria (user-observable in Obsidian)
1. Header shows status / dots / auto-open / sort only — no badge button in ANY theme.
2. Bottom of the pane: badge button appears ONLY in spine, directly above the theme
   button, styled like it; label 'Badges: counts' | 'Badges: initials' with next-mode
   tooltip; completely hidden (not just disabled) in chips and cards.
3. chips/cards ALWAYS show number badges (count>0 → number, count=0 → none) even when
   badgeMode === 'initials' is persisted; monograms never appear in these themes.
4. Spine + counts: identical to today's spine.
5. Spine + initials: vertical monogram in the name slot (≤2 chars), full name on hover,
   number badge still in its slot when count>0, count-0 rows still show the monogram,
   folder span and alias pills unchanged; clicking the row inserts as before.
6. Badge toggle click re-renders ALL visible sections (current + folder + vault); label
   and monograms flip immediately.
7. Theme cycle: chips→spine shows the button; spine→chips hides it and shows numbers;
   back to spine restores the mode it had (setting never rewritten by theme switches).
8. badgeMode and displayTheme persist across plugin reload / Obsidian restart.

Runtime verification: open pane → footer is theme-only in chips; cycle to spine → two
stacked footer buttons; click badge → monograms swap into name slots, numbers stay;
hover a monogram → full name; count-0 row → monogram only; cycle to chips → button
vanishes, numbers everywhere; back to spine → initials view returns; reload plugin →
both settings retained; narrow the pane → vertical monogram legible; click monogram row
→ insert fires; bun test / typecheck / build-deploy green.

## Risks / simplification traps
- **Building the footer badge button inside refresh()/renderSection** → duplicated every
  poll/gate retry. Build once in the constructor, like themeToggleEl/emptyHintEl.
- **Visibility update missed on theme change**: if visibility is only set in the badge
  handler or constructor, a theme cycle leaves the button visible in chips. Put label +
  visibility render at the top of refresh() beside renderThemeButton() — one code path.
- **Chips/cards regression**: threading badgeMode into chips/cards or reusing the
  initials branch there breaks byte-identity. Only renderSpineRow consults badgeMode;
  chips/cards emit the count branch unconditionally.
- **Count-branch drift**: don't "improve" count rendering while scoped in; today's
  `count > 0` gating/classes/no-title is the contract (count===0 → no badge).
- **Spine alias rows / empty-name rows**: monogram from row.base only; alias pills
  untouched; empty base → today's empty-name output, NOT a folder fallback in the name slot.
- **Tooltip drift**: adding `, count N` to the monogram title or a title to the count
  badge deviates from the decided semantics.
- **Footer wipe/stacking**: button must not live in/under a section (section.empty() and
  hidden-section display:none would eat it); CSS margins assume theme was the first
  footer control — revisit the two footer buttons' margin rules together, do not add a
  new toolbar container.
- **refresh(true) in handlers** would skip the vault section — full refresh only, as the
  existing toggle handlers already do.
- **Removing the header creation but keeping a dead reference** (double element, or
  renderBadgeButton targeting a removed node) → null deref or invisible button; move the
  element creation and keep the two methods pointed at it, one element total.

## Open questions for the plan pass
1. Exact styles.css adjustment: shared button styling already covers both footer buttons;
   only margin-top stacking needs one review (theme button rule at lines 156–160).
2. Test sweep for header-placement assumptions on 'link-dictate-co-badge-toggle' and for
   renderThemeRow's badgeMode threading signature.
