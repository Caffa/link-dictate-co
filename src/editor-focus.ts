export interface FocusableLeaf {
	view?: unknown;
}

export class EditorFocusTracker {
	// Wider than the focus-only field so insertAtCursor can call
	// replaceSelection when the tracked editor supports it; tryTrack still
	// guards only `editor?.focus`, so a { focus }-only editor double tracks.
	private lastView: { editor?: { focus: () => void; replaceSelection?: (text: string) => void } } | null = null;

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
