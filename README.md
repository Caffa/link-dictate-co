# Link Dictate Co

Obsidian sidebar plugin that turns vault links into one-click inserts for the Handy voice-dictation app.
Click a link in the panel and its `[[wikilink]]` (or `[[Target|Alias]]`) token is inserted into the note
you are dictating in, either through Handy's Voice Insert API while Handy is recording or straight
into the last-typed editor's cursor when Handy is idle.

## How it works

The plugin talks only to Handy's loopback Voice Insert API on `127.0.0.1:<port>`:

- `GET /state` with `Authorization: Bearer <secret>` — polled every 2 seconds while the panel is open.
  Returns `recording` or not. HTTP 401 is shown as `Unauthorized — check secret`; every other
  failure — any non-200 response or a transport failure — as `Handy unreachable`.
- `POST /insert` with `Authorization: Bearer <secret>` and body `{"text": "[[Token]]"}` — sends the
  token while Handy is recording.
- `GET /health` — used by the settings tab's **Test connection** button.

All requests go through Obsidian's `requestUrl` with `throw: false`, so Handy being offline never throws
out of the poll loop.

## Install (manual)

Requires Obsidian desktop 1.4.0 or later (`isDesktopOnly: true`).

```sh
bun install
bun run build        # tsc typecheck + esbuild -> main.js
mkdir -p "<vault>/.obsidian/plugins/link-dictate-co"
cp main.js manifest.json styles.css "<vault>/.obsidian/plugins/link-dictate-co/"
```

Then enable **Link Dictate Co** under Settings → Community plugins and open the panel from the ribbon
`link` icon or the **Link Dictate Co: Open panel** command.

`sendToNovelVault.sh` is the author's deploy helper: it runs `bun run build`, stages `main.js`,
`manifest.json`, and `styles.css` into a `link-dictate-co/` folder, and copies it into the author's own
vaults. It is not needed for a normal install.

Development checks: `bun run typecheck`, `bun run test` (bun test).

## Handy setup

1. Open Handy → Integrations and enable the Voice Insert API.
2. Note the port it listens on and the Bearer token.
3. In Obsidian, set **Handy port** and **Handy secret** (paste the token).
4. Click **Test connection** and expect the notice "Handy is reachable".

The default port in the plugin is `48213`. If Handy listens on a different port (for example `48212`),
set that port in the settings.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| Handy port | `48213` | Loopback HTTP port Handy listens on |
| Handy secret | `""` | Bearer token from Handy → Integrations |
| Insert style | `wikilink` | `wikilink` inserts `[[Target]]`; `alias` inserts `[[Target\|Alias]]` when the link has a usable alias. Clicking an alias sub-row always inserts with that alias |
| Link filter | `""` (all links) | Comma-separated, case-insensitive substrings. A link is shown only if its note name (basename) or full vault path contains one of them. The matched text is trimmed from the displayed name |
| Open panel when recording starts | on | Reveals the panel when a poll first reports recording (the idle→recording transition, or the first poll while an already-recording Handy is seen by a fresh panel); collapses the right dock when recording stops. Acts only while an Obsidian window is the focused app — a recording started in another app opens nothing while you're away, then surfaces once if you return to Obsidian while still recording, and a recording that ends elsewhere leaves the dock untouched. The panel leaf and its poller stay alive |
| Show current-note links | on | Links that appear in the current note |
| Show same-folder links | on | Most-used links across the other notes in the current note's folder |
| Show vault-wide links | on | Top 25 links by total occurrence across the whole vault |
| Link ordering | `position` | `position`: recently used in the current note (by last link occurrence, newest first). `frequency`: most frequent in this note first, ties broken by folder frequency. `frequency-combined`: combined current-note + folder counts (falls back to plain `frequency` when same-folder links are off) |
| Panel theme | `chips` | `chips`, `spine`, or `cards` layout |
| Alias display | `used` | `all`: every frontmatter alias as a sub-row. `used`: only aliases already written somewhere in the current note or its folder |
| Test connection | — | Calls `GET /health` and reports "Handy is reachable" or "Handy is down or unreachable" |

When both current-note and same-folder sections are enabled they merge into a single
"Current note & folder" section; otherwise they render as "Current note" and "Same folder".
The vault-wide section is repainted only on full refreshes, not on active-leaf-change refreshes.

## The panel

- **Header**: status pill (`Recording`, `Idle`, `Unauthorized — check secret`, `Handy unreachable`),
  sent dots (one per token accepted by Handy in this recording, capped at 6 and cleared once Handy
  stops recording), the **Auto-open: on/off** toggle (writes `openOnRecording` live), and the sort
  toggle showing the current ordering.
- **Themes**:
  - `chips` — compact header line per link plus a grid of alias buttons.
  - `spine` — vertical spine with the name (or initials) and alias pills; the only theme where name
    mode and counts apply.
  - `cards` — card header plus full-width alias buttons.
- **Footer buttons**: theme cycle, plus **Names** and **Counts** toggles that only appear in the
  `spine` theme. Cycling Names to `initials` forces Counts off.
- **Click behavior** (fires on pointerdown; alias buttons also respond to Enter/Space):
  - Handy recording → after a 300 ms settle the plugin refocuses the tracked editor and pushes the
    token through `POST /insert` so Handy types it. Accepted tokens get a sent dot. A `not_recording`
    reply (409) falls back to a local paste.
  - Handy idle → pastes the token at the last-typed editor's cursor without focusing it, so focus
    stays on the panel.
  - Handy down → pastes locally and shows "Handy unreachable — pasted into note".
  - Unauthorized → no insert, notice "Handy rejected the secret".
- **Data-readiness gate**: a refresh that would read a markdown file whose metadata cache is not yet
  resolved is deferred (retried every 500 ms, up to 10 s), so the panel keeps its last complete render
  instead of showing partial link data.
- **Multi-window tracking**: the panel shows the links of the last markdown editor you actually
  focused, across pop-out windows. Clicking the panel in another window does not retarget it, and the
  local-paste path writes without raising that editor's window.
- Links whose basename collides with a note in another folder are inserted with their full vault
  path (minus `.md`) and show their folder in the row.

## Link Colorer integration

Optional. When the Link Colorer plugin (2.1.0+, public API v1) is installed and ready, its API is
picked up from `getApi()` or the `window.linkColorerApi` fallback. Each row asks for its display color
with `getDisplayColorForLink(text, { sourcePath, cachedOnly })` and falls back to `getColorForLink`
when the provider lacks the display method. The panel refreshes on the `link-colorer:recolor`
workspace event and on `css-change`. If no API is available, or the color is null, rows are rendered
without color styling.

## Limitations

- Desktop only (`isDesktopOnly: true`).
- Requires Handy running locally on the same machine; the plugin only talks to `127.0.0.1`.
- The panel is closed = no poller: no status updates, no auto-open, and no sent-link tracking.
- Vault-wide and same-folder lists are capped at 25 links each.
- `manifest.json` keeps `minAppVersion` 1.4.0; fallbacks exist for Obsidian builds before 1.7.2's
  `ensureSideLeaf` / `revealLeaf`.
