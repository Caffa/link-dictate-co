import { describe, expect, it } from 'bun:test';
import { EditorFocusTracker } from '../src/editor-focus';

function makeMarkdownLeaf(focus = () => {}, replaceSelection?: (text: string) => void) {
	const editor: { focus: () => void; replaceSelection?: (text: string) => void } = { focus };
	if (replaceSelection) editor.replaceSelection = replaceSelection;
	return {
		view: {
			getViewType: () => 'markdown',
			editor,
		},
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
});
