# Roadmap next — candidates ranked (2026-12-24)

Written because the job that commissioned it required ONE researched, device-free,
unit-testable roadmap item — and after re-reading BLUEPRINT.md (Where it stands + Log)
and every `research/*.md`, **none qualifies today**: every researched item is already
implemented. This doc ranks what remains and states what unblocks each, so the next
session can pick cleanly instead of re-deriving this survey.

## Method

- Re-read all 15 `research/*.md` docs; each maps to an implemented log entry:
  spine-two-toggles → 47cdd6a, spine-initials → 91bbe6c, badge-toggle → 66c050e,
  theme-footer → 24cd856, pane-badge → 66c050e (spine-narrowed by 91bbe6c), pane-gating → 5626e7b/1634e15,
  multiwindow-editor-focus → 58659fd + d5b9293, insert-behavior → 2ede8c3.
- Residual "open questions" inside those docs are either cosmetic (accepted in their
  interpretation docs) or require Pamela's device — none is a shippable,
  unit-testable feature.
- The 2026-12-24 session itself is the Obsidian 1.16 compat pass (a job in its own right, not a
  roadmap item; its BLUEPRINT log entry is added by the keeper agent).

## Candidates, ranked

### 1. Relevant-links (2-hop) section — the real feature candidate
- Source: BLUEPRINT 2026-11-16 log ("Next: … add the 'relevant links' (e.g. 2-hop)
  section for Zettelkasten"); never researched.
- What: a fourth panel section listing notes 2 hops away in the `resolvedLinks`
  graph (current note → its links → their links), ranked by something sensible
  (edge count?), filtered by `linkFilters`, gated by the data-ready machinery.
- Unit-testable without a device once scoped: the graph walk belongs in pure modules
  (`src/links.ts`/`src/display.ts`) with bun tests like the existing ranking helpers.
- **Unblocked by**: one interpretation → findings → plan research cycle (device-free)
  covering: definition of "2-hop" on cycles/backlinks, ranking, perf on the 13k-file
  Novel-Writing vault, section placement/label, settings toggle. Visual + runtime
  verification still needs Obsidian, as always.

### 2. Refresh-guard: restrict `active-leaf-change` refreshes to markdown leaves
- Source: `research/multiwindow-editor-focus-recon.md` finding #2 ("worth gating:
  refresh on active-leaf-change only for markdown leaves").
- Status: researched, but its motivating failure (pane clicks repainting window-B's
  links) was fully fixed by the tracker source + the d5b9293 suppression (window now
  `NON_EDITOR_SUPPRESS_MS = 1000` after 5d77edb; 500 ms at the time of the recon). The
  residual benefit is fewer repaints that the recon itself calls "harmless", plus a
  slightly narrower mid-click DOM-rebuild window for non-editor leaf switches.
- **Unblocked by**: nothing hard — but it lives in the most device-sensitive area of
  this codebase (two 2026-12-20 runtime-verification failures there), and it
  interlocks with the 1 s suppression (`NON_EDITOR_SUPPRESS_MS`, src/editor-focus.ts) and
  the 700 ms restore repaint. Do it only
  alongside the next planned device session so the interaction can be verified; until
  then it is deliberately NOT implemented (speculative-risk, near-zero user benefit).

### 3. Deferred/background-leaf poll throttling (battery/CPU question)
- Source: `research/pane-gating-recon.md` UNCERTAIN block — whether the 2 s `/state`
  poll keeps firing (or gets throttled) when the panel leaf is collapsed/backgrounded.
  Matters for the auto-stash behavior (2026-12-08) and mobile/lid-closed usage.
- **Unblocked by**: a device session (Obsidian devtools observation or the decompiled
  1.15/1.16 runtime) to establish the fact. No code until the fact exists.

### 4. Mobile consideration under Obsidian 1.16
- Context: `manifest.json` has `isDesktopOnly: true`. Obsidian 1.16's native interface
  overhauled mobile sidebars, so the UI would render; but the plugin's whole value is
  POSTing to a loopback Handy instance on the same machine.
- **Unblocked by**: a Handy-side decision (mobile Handy build, or a LAN bridge
  endpoint), then: flip `isDesktopOnly`, audit `requestUrl`+loopback assumptions,
  `sendToNovelVault.sh` desktop paths, and on-device testing. Research-only until
  Handy can answer.

### 5. Hygiene backlog (ride-along items, no research needed)
- `src/plugin.ts` (~line 76): leftover `console.debug('[ldc] leaf-change', …)` fires on
  every leaf change — remove or gate behind a debug flag in some future commit.
- `src/view.ts` is ~700 lines, over the 500-line house rule — a split is a separate
  refactor task with green-test cover, not an emergency.
- Six `research/*.md` files and `Map-Of-Project.md` are untracked in the working tree
  (past sessions never committed them) — commit them explicitly by path at the start
  of the next session so recon work is durable.

## Decision record (2026-12-24 job)

- No item implemented this session. Rationale: candidate 2 was the only
  researched+device-free one; its justification evaporated with d5b9293 and the area
  needs a paired device session → implementing it would be speculative. Candidates 1/3/4
  are blocked on research or device by definition. Per the job rule "implement nothing
  speculative", this doc is the deliverable instead.
