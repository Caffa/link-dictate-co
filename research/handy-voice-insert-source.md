# Handy voice-insert HTTP API — source findings

**Scope note:** A local clone exists at `~/Local-Projects-2026/Handy-Fork/stable-handy` (a fork of cjpais/Handy). The voice-insert HTTP API lives ONLY in this fork. Upstream `cjpais/Handy/main` does **not** have `src-tauri/src/voice_insert/` — fetching `raw.githubusercontent.com/cjpais/Handy/main/src-tauri/src/voice_insert/server.rs` returns 404, and the upstream tree lists no `voice_insert` dir (upstream uses a single `src-tauri/src/actions.rs`). So everything below describes the fork's "Phase 1" voice-insert implementation; if the user means upstream main, the insert API does not exist there.

Source: `~/Local-Projects-2026/Handy-Fork/stable-handy/src-tauri/src/voice_insert/`

## Q1. HTTP server / insert feature

Server file: `src-tauri/src/voice_insert/server.rs` — a hand-rolled HTTP/1.1 over `std::net` (httparse), bound to 127.0.0.1 only, one request per connection.

POST /insert handler is `handle_request` (server.rs lines 106–147):
- Auth: `bearer_ok` (lines 55–66) requires `Authorization: Bearer <token>`; an empty configured token denies everything (401).
- Body must be JSON with a `text` string field (trimmed); missing/empty/invalid → 400; oversized (>4096) → 400.
- Gate: `if !deps.is_recording()` → 409 `{"error":"not_recording"}` (lines 135–137).
- `deps.record_token(trimmed)` → `RegistryError::NotRecording` → 409; `RegistryError::BufferFull` → 413 (lines 138–146).

The app-side adapter `AppInsertDeps` (lines 319–356) gates on `TranscriptionCoordinator` state `AppState::Recording` only (Confirming/UsbCycling/Processing → 409), then calls `registry.record_token_with_refresh(text)` and emits a `StreamTextEvent` (committed + tentative) so the overlay shows the insert immediately.

What it does with the text: it does NOT type keystrokes. It stores an `InjectedToken` (text + anchors: `chars_anchor`, `ms_anchor`, optional `clip_anchor_ms`, optional `stream_anchor_ms`) in `VoiceInsertRegistry` (`registry.rs`) and re-splices all tokens into the cached live display base. The actual typing of the final text happens at finalize via the normal paste path (see Q2/Q5).

Settings (`src-tauri/src/settings/types.rs` lines 829–844, `defaults.rs` lines 182–184): `voice_insert_enabled: bool` (default false), `voice_insert_port: u16`, `voice_insert_token: String` (regenerated bearer token). Per-recording token cap `MAX_TOKENS_PER_SESSION = 256` (`registry.rs` line 38).

## Q2. Mid-recording insert — how transcription continues

The registry is explicitly "owned outside the transcription coordinator" (`registry.rs` doc comment). The actions layer hooks `begin`/`finalize`/`take_final` into the recording lifecycle (`router.rs` line 106 `registry.begin(...)`, line 408 finalize, `transcribe.rs` lines 561–564 & 804–810). The insert server itself never touches the audio/transcription pipeline.

- Transcription chunking (`src-tauri/src/audio_toolkit/chunking.rs`) is pure VAD-based long-form chunking (TARGET_SECONDS 30s, MAX_CHUNK_SAMPLES 40×16kHz), with no reference to inserts.
- So a mid-recording insert does NOT restart or split the transcription pipeline; audio keeps streaming and the ongoing transcription continues as one stream.
- During recording, live captions re-derive text each tick via `splice_display` (`splice.rs` lines 612–638), inserting tokens at their `chars_anchor` — tokens neither accumulate nor get lost to the 2.5s batch rewrite.
- At finalize, `registry.take_final(session)` returns `(Vec<InjectedToken>, AnchorTotals)`, and `splice_tokens_with_timeline` (`splice.rs` lines 566–601) splices tokens into the final transcription text at their anchor positions (fraction of base char count, with word-boundary snap + join tidy).
- The final text (original transcript + spliced inserts) is then typed as ONE blob via `utils::paste` (`router.rs` line 1265: `utils::paste(pasted_text, ...)`), which is clipboard write + enigo paste keystroke (`clipboard.rs`: `paste_via_clipboard` → `send_paste_keys_and_verify` using `enigo` Keyboard; paste methods CtrlV / CtrlShiftV / ShiftInsert). `enigo = "0.6.1"` is a Cargo dependency.

## Q3. Parameters beyond text

Only `text`. `server.rs` lines 120–123:
```rust
let text = match parsed.get("text").and_then(|v| v.as_str()) {
    Some(t) => t,
    None => return (400, error_body("missing_text")),
};
```
Trimmed server-side (`text.trim()`). No context hints, casing, or position fields. Position is implied by the token's anchor (char/time/clip), not by a request parameter.

## Q4. Capitalization at segment starts / settings

No `capitalize`, `capitalise`, `auto_capital`, `sentence_case`, or `punctuate` setting exists anywhere in `src-tauri/src/settings/`. The only insert-related settings are `voice_insert_enabled`/`_port`/`_token`.

Capitalization code that exists (`src-tauri/src/audio_toolkit/text.rs`):
- `opens_sentence(kept)` (line 1096): true when nothing but whitespace so far, or last visible char ends a sentence (`. ! ? …`).
- `push_restoring_capital` (line 1105): while `capital_owed` is set, uppercases the first alphanumeric char of `segment`. Used only inside `remove_filler_matches` (line 1121) so a capitalized sentence-opening filler hands its capital to the replacement word (e.g. "Um, so I think" → "So I think").
- `preserve_case_pattern` (~line 580): preserves ALL-caps / initial-cap of a correction replacement.

The splice tidy (`insert_token_at`, `strip_pre_token_punct`, `emit_post_token_join` in `splice.rs`) gates on sentence continuation (lowercase following word) but **token text is never mutated** — the doc comment (lines 19–31) states "token text is never mutated". So there is NO automatic capitalization of the first word after an insert or after a new transcription chunk; capitalization is only the filler-removal hand-off and correction case-preservation.

## Q5. Summary — (a) vs (b) vs (c)

**(b), with a precision note:** Handy types the transcription as one stream; inserts are splice-level (not keystroke-level). A mid-recording insert records a token with an anchor into a side registry and does not touch the whisper/VAD transcription pipeline — no split, no restart, no segment boundary at the insert point. At finalize the tokens are spliced into the final transcript at their anchor positions (`splice_tokens_with_timeline`), and the whole text is pasted once via clipboard+enigo (`utils::paste`). The post-insert tail is NOT re-run through sentence-case logic and is NOT auto-capitalized; token text passes through byte-identical.

Not (a): no transcription split at insert boundaries, no first-word capitalization of the post-insert chunk. Not (c): the behavior is deterministic and documented in source.

Confidence: HIGH for the fork (`Handy-Fork/stable-handy`) source as read. KEY CAVEAT: this `voice_insert` API is fork-specific and ABSENT from upstream `cjpais/Handy/main` (404 on raw file; no such directory in the upstream tree). If the question targets upstream Handy main, there is no local voice-insert HTTP API at all.
