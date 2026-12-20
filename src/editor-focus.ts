export interface FocusableLeaf {
	view?: unknown;
}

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

	tryTrack(leaf: unknown): void {
		if (!leaf) return;
		const view = (leaf as FocusableLeaf).view;
		if (!view) return;
		const viewType = (view as { getViewType?: () => string }).getViewType?.();
		if (viewType !== 'markdown') return;
		const editor = (view as { editor?: { focus?: () => void } }).editor;
		if (typeof editor?.focus !== 'function') return;
		this.lastView = view as { editor: { focus: () => void; replaceSelection?: (text: string) => void } };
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

	// Local insert path used when Handy is not recording: put the focused editor
	// back in charge and paste the token at the cursor. Returns false (so the
	// caller can show a notice) if there is no tracked editor, if it lacks
	// replaceSelection, or if either call throws.
	insertAtCursor(text: string): boolean {
		if (!this.lastView?.editor?.focus) return false;
		try {
			this.lastView.editor.focus();
			const editor = this.lastView.editor;
			if (typeof editor.replaceSelection !== 'function') return false;
			editor.replaceSelection(text);
			return true;
		} catch {
			return false;
		}
	}
}
