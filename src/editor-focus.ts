export interface FocusableLeaf {
	view?: unknown;
}

// After a non-editor pane activates (e.g. clicking the dictation pane in a
// pop-out window), Obsidian's deferred window-focus activation re-activates
// that window's most-recent editor leaf ~100ms later (reported as late as
// 500ms+ in the field). An editor activation this soon after a non-editor
// leaf is that automatic re-activation, not a user switch, so it must not
// retarget the tracker. 1000ms still keeps a real editor re-click recoverable
// with one extra click.
const NON_EDITOR_SUPPRESS_MS = 1000;

export class EditorFocusTracker {
	// Wider than the focus-only field so insertAtCursor can call
	// replaceSelection when the tracked editor supports it; tryTrack still
	// guards only `editor?.focus`, so a { focus }-only editor double tracks.
	// `file` is duck-typed because tryTrack must not require it: a markdown
	// leaf can be active before its file loads.
	private lastView:
		| {
				editor?: { focus: () => void; replaceSelection?: (text: string) => void };
				file?: { path?: unknown };
		  }
		| null = null;

	// Timestamp of the last non-editor leaf activation; -Infinity until one,
	// so the first editor activation is never suppressed.
	private recentNonEditorAt = -Infinity;

	// `now` is injectable for deterministic tests; production callers omit it.
	tryTrack(leaf: unknown, now: number = Date.now()): void {
		if (!leaf) return;
		const view = (leaf as FocusableLeaf).view;
		if (!view) return;
		const viewType = (view as { getViewType?: () => string }).getViewType?.();
		if (viewType !== 'markdown') {
			this.recentNonEditorAt = now;
			console.debug('[ldc] non-editor leaf focused; suppression armed', viewType ?? '(no view type)');
			return;
		}
		const editor = (view as { editor?: { focus?: () => void } }).editor;
		if (typeof editor?.focus !== 'function') {
			this.recentNonEditorAt = now;
			return;
		}
		// Inside the suppression window: the deferred window-restore
		// re-activation. Skip without retargeting and without consuming the
		// suppression state, so a second rapid re-activation is skipped too.
		if (now - this.recentNonEditorAt < NON_EDITOR_SUPPRESS_MS) {
			console.debug('[ldc] skipping re-activation inside suppression window');
			return;
		}
		this.lastView = view as { editor: { focus: () => void; replaceSelection?: (text: string) => void } };
		console.debug('[ldc] tracking editor', (view as { file?: { path?: unknown } }).file?.path);
	}

	// Resolves the file path of the last markdown editor the user actually
	// focused. A missing/empty path returns null WITHOUT pruning: a display
	// query must not destroy refocus/insert dictation state. Only an editor
	// guard failure or membership failure forgets the view: the membership
	// check against workspace markdown leaves is the staleness guard, because
	// a closed view can still hold `file`.
	currentTrackedFilePath(workspace: unknown): string | null {
		const view = this.lastView;
		if (!view) return null;
		if (typeof view.editor?.focus !== 'function') {
			this.lastView = null;
			return null;
		}
		const path = view.file?.path;
		if (typeof path !== 'string' || path === '') {
			// Path-shape failure: keep lastView so refocus/insert still work.
			return null;
		}
		if (!this.isTrackedViewLive(workspace, view)) {
			this.lastView = null;
			return null;
		}
		return path;
	}

	// True unless we can positively tell the tracked view is gone. Skips the
	// check when the workspace can't enumerate markdown leaves (missing,
	// throws, non-array) — never invalidate on unavailable evidence.
	private isTrackedViewLive(workspace: unknown, view: unknown): boolean {
		const getLeavesOfType = (workspace as { getLeavesOfType?: unknown } | null)?.getLeavesOfType;
		if (typeof getLeavesOfType !== 'function') return true;
		let leaves: unknown;
		try {
			leaves = getLeavesOfType.call(workspace, 'markdown');
		} catch {
			return true;
		}
		if (!Array.isArray(leaves)) return true;
		return leaves.some((leaf) => (leaf as { view?: unknown } | null)?.view === view);
	}

	refocus(): boolean {
		if (!this.lastView?.editor?.focus) return false;
		try {
			this.lastView.editor.focus();
			return true;
		} catch {
			return false;
		}
	}

	// Local insert path used when Handy is not recording: paste the token at
	// the cursor of the tracked editor WITHOUT focusing it. replaceSelection
	// writes the buffer without raising the editor's window, so focus stays
	// where the user is — no cross-window focus ping-pong. Returns false (so
	// the caller can show a notice) if there is no tracked editor, if it lacks
	// replaceSelection, or if the call throws.
	insertAtCursor(text: string): boolean {
		if (!this.lastView?.editor?.replaceSelection) return false;
		try {
			this.lastView.editor.replaceSelection(text);
			return true;
		} catch {
			return false;
		}
	}
}
