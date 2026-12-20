import { describe, expect, it } from 'bun:test';
import { EditorFocusTracker } from '../src/editor-focus';

function makeMarkdownLeaf(
	focus = () => {},
	replaceSelection?: (text: string) => void,
	filePath?: string,
) {
	const editor: { focus: () => void; replaceSelection?: (text: string) => void } = { focus };
	if (replaceSelection) editor.replaceSelection = replaceSelection;
	const view: Record<string, unknown> = {
		getViewType: () => 'markdown',
		editor,
	};
	if (filePath !== undefined) view.file = { path: filePath };
	return {
		view,
	};
}

function makeWorkspace(leaves: unknown[]) {
	return {
		getLeavesOfType: () => leaves,
	};
}

function makeEmptyLeaf() {
	return {
		view: {
			getViewType: () => 'empty',
			editor: { focus: () => {} },
		},
	};
}

describe('EditorFocusTracker', () => {
	it('tracks a markdown-shaped leaf', () => {
		const tracker = new EditorFocusTracker();
		const focus = () => {};
		tracker.tryTrack(makeMarkdownLeaf(focus));
		expect(tracker.refocus()).toBe(true);
	});

	it('ignores non-markdown views', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(makeEmptyLeaf());
		expect(tracker.refocus()).toBe(false);
	});

	it('ignores leaves without an editor', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack({ view: { getViewType: () => 'markdown' } });
		expect(tracker.refocus()).toBe(false);
	});

	it('latest wins and overwrites previous', () => {
		const tracker = new EditorFocusTracker();
		let firstFocused = false;
		let secondFocused = false;
		tracker.tryTrack(
			makeMarkdownLeaf(() => {
				firstFocused = true;
			}),
		);
		tracker.tryTrack(
			makeMarkdownLeaf(() => {
				secondFocused = true;
			}),
		);
		expect(tracker.refocus()).toBe(true);
		expect(secondFocused).toBe(true);
		expect(firstFocused).toBe(false);
	});

	it('does not throw when tryTrack receives null', () => {
		const tracker = new EditorFocusTracker();
		expect(() => tracker.tryTrack(null)).not.toThrow();
		expect(tracker.refocus()).toBe(false);
	});

	it('refocus returns false when nothing tracked', () => {
		const tracker = new EditorFocusTracker();
		expect(tracker.refocus()).toBe(false);
	});

	it('refocus returns false when focus throws', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(
			makeMarkdownLeaf(() => {
				throw new Error('stale editor');
			}),
		);
		expect(tracker.refocus()).toBe(false);
	});

	it('insertAtCursor focuses then calls replaceSelection with the text', () => {
		const tracker = new EditorFocusTracker();
		let focused = false;
		const received: string[] = [];
		tracker.tryTrack(
			makeMarkdownLeaf(
				() => {
					focused = true;
				},
				(text) => {
					received.push(text);
				},
			),
		);
		expect(tracker.insertAtCursor('[[Foo]]')).toBe(true);
		expect(focused).toBe(true);
		expect(received).toEqual(['[[Foo]]']);
	});

	it('insertAtCursor returns false when nothing tracked', () => {
		const tracker = new EditorFocusTracker();
		expect(tracker.insertAtCursor('[[Foo]]')).toBe(false);
	});

	it('insertAtCursor returns false when the editor has only focus (no replaceSelection)', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(makeMarkdownLeaf(() => {}));
		expect(tracker.insertAtCursor('[[Foo]]')).toBe(false);
	});

	it('insertAtCursor returns false without throwing when replaceSelection throws', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(
			makeMarkdownLeaf(
				() => {},
				() => {
					throw new Error('stale editor');
				},
			),
		);
		let ok: boolean | undefined;
		expect(() => {
			ok = tracker.insertAtCursor('[[Foo]]');
		}).not.toThrow();
		expect(ok).toBe(false);
	});

	it('currentTrackedFilePath returns the tracked file path when the view is a workspace member', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'notes/todo.md');
		tracker.tryTrack(leaf);
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe('notes/todo.md');
	});

	it('currentTrackedFilePath follows the latest tracked editor', () => {
		const tracker = new EditorFocusTracker();
		const first = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		const second = makeMarkdownLeaf(() => {}, undefined, 'b.md');
		tracker.tryTrack(first);
		tracker.tryTrack(second);
		expect(tracker.currentTrackedFilePath(makeWorkspace([second]))).toBe('b.md');
	});

	it('tracking a non-markdown pane leaves the tracked file path unchanged', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(leaf);
		tracker.tryTrack(makeEmptyLeaf());
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe('a.md');
	});

	it('invalidates a stale tracked view and prunes it', () => {
		const tracker = new EditorFocusTracker();
		// focus works, so a false refocus proves the view was pruned, not broken
		tracker.tryTrack(makeMarkdownLeaf(() => {}, undefined, 'gone.md'));
		const other = makeMarkdownLeaf(() => {}, undefined, 'other.md');
		expect(tracker.currentTrackedFilePath(makeWorkspace([other]))).toBe(null);
		expect(tracker.refocus()).toBe(false);
		expect(tracker.insertAtCursor('[[X]]')).toBe(false);
	});

	it('skips the membership check when getLeavesOfType throws', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(leaf);
		expect(
			tracker.currentTrackedFilePath({
				getLeavesOfType: () => {
					throw new Error('boom');
				},
			}),
		).toBe('a.md');
	});

	it('returns null when the tracked view has no file', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf();
		tracker.tryTrack(leaf);
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe(null);
		expect(tracker.refocus()).toBe(true); // missing path must not prune
	});

	it('returns null without pruning when the tracked file path is empty', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(makeMarkdownLeaf(() => {}, undefined, ''));
		expect(tracker.currentTrackedFilePath(makeWorkspace([]))).toBe(null);
		expect(tracker.refocus()).toBe(true); // pruning did NOT happen
	});

	it('returns null when nothing is tracked', () => {
		const tracker = new EditorFocusTracker();
		expect(tracker.currentTrackedFilePath(makeWorkspace([]))).toBe(null);
	});

	it('returns the path when the workspace has no getLeavesOfType', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(leaf);
		expect(tracker.currentTrackedFilePath({})).toBe('a.md');
	});

	it('returns the path when getLeavesOfType returns a non-array', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(leaf);
		expect(tracker.currentTrackedFilePath({ getLeavesOfType: () => 'nope' })).toBe('a.md');
	});

	it('returns null without pruning when the tracked file path is not a string', () => {
		const tracker = new EditorFocusTracker();
		const leaf = {
			view: {
				getViewType: () => 'markdown',
				editor: { focus: () => {} },
				file: { path: 42 },
			},
		};
		tracker.tryTrack(leaf);
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe(null);
		expect(tracker.refocus()).toBe(true); // pruning did NOT happen
	});

	it('a non-markdown leaf does not change the tracked path and starts the suppression window', () => {
		const tracker = new EditorFocusTracker();
		const leaf = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(leaf, 1000);
		tracker.tryTrack(makeEmptyLeaf(), 1100);
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe('a.md');
		// Within the window, a markdown activation is the deferred restore.
		const deferred = makeMarkdownLeaf(() => {}, undefined, 'b.md');
		tracker.tryTrack(deferred, 1200);
		expect(tracker.currentTrackedFilePath(makeWorkspace([leaf]))).toBe('a.md');
	});

	it('markdown tryTrack within 500ms of a non-markdown tryTrack is ignored', () => {
		const tracker = new EditorFocusTracker();
		let oldFocused = false;
		let newFocused = false;
		tracker.tryTrack(
			makeMarkdownLeaf(
				() => {
					oldFocused = true;
				},
				undefined,
				'a.md',
			),
			1000,
		);
		tracker.tryTrack(makeEmptyLeaf(), 1300);
		tracker.tryTrack(
			makeMarkdownLeaf(
				() => {
					newFocused = true;
				},
				undefined,
				'b.md',
			),
			1400,
		);
		expect(tracker.refocus()).toBe(true);
		expect(oldFocused).toBe(true);
		expect(newFocused).toBe(false);
	});

	it('markdown tryTrack 501ms after a non-markdown tryTrack is tracked', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(makeMarkdownLeaf(() => {}, undefined, 'a.md'), 1000);
		tracker.tryTrack(makeEmptyLeaf(), 1100);
		const late = makeMarkdownLeaf(() => {}, undefined, 'b.md');
		tracker.tryTrack(late, 1100 + 501);
		expect(tracker.currentTrackedFilePath(makeWorkspace([late]))).toBe('b.md');
	});

	it('two rapid editor activations after a pane click are both ignored', () => {
		const tracker = new EditorFocusTracker();
		const original = makeMarkdownLeaf(() => {}, undefined, 'a.md');
		tracker.tryTrack(original, 1000);
		tracker.tryTrack(makeEmptyLeaf(), 1100); // the pane click
		const deferred1 = makeMarkdownLeaf(() => {}, undefined, 'b.md');
		const deferred2 = makeMarkdownLeaf(() => {}, undefined, 'c.md');
		tracker.tryTrack(deferred1, 1200);
		tracker.tryTrack(deferred2, 1250);
		// Suppression state must survive the first skipped activation.
		expect(tracker.currentTrackedFilePath(makeWorkspace([original]))).toBe('a.md');
	});

	it('editor-to-editor switching with no non-editor leaf still tracks the latest', () => {
		const tracker = new EditorFocusTracker();
		tracker.tryTrack(makeMarkdownLeaf(() => {}, undefined, 'a.md'), 1000);
		const second = makeMarkdownLeaf(() => {}, undefined, 'b.md');
		tracker.tryTrack(second, 1100);
		expect(tracker.currentTrackedFilePath(makeWorkspace([second]))).toBe('b.md');
	});
});
