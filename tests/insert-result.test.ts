import { describe, expect, it } from 'bun:test';
import { applyInsertResult } from '../src/insert-result';
import type { InsertNoticeKind } from '../src/insert-result';
import type { InsertResult } from '../src/handy-client';

describe('applyInsertResult', () => {
	it('ok routes to the sent handler only', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('ok', '[[Foo]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(sent).toEqual(['[[Foo]]']);
		expect(inserted).toEqual([]);
		expect(notices).toEqual([]);
	});

	it('not_recording inserts locally and shows no notice when an editor is available', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('not_recording', '[[Bar]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(inserted).toEqual(['[[Bar]]']);
		expect(notices).toEqual([]);
		expect(sent).toEqual([]);
	});

	it('not_recording falls back to a no_editor notice (insertLocal still receives the token) with no editor', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('not_recording', '[[Baz]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return false;
			},
			notice: (k) => notices.push(k),
		});
		expect(inserted).toEqual(['[[Baz]]']);
		expect(notices).toEqual(['no_editor']);
		expect(sent).toEqual([]);
	});

	it('unauthorized routes to the matching notice kind', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('unauthorized', '[[X]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(sent).toEqual([]);
		expect(inserted).toEqual([]);
		expect(notices).toEqual(['unauthorized']);
	});

	it('buffer_full routes to the matching notice kind', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('buffer_full', '[[X]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(sent).toEqual([]);
		expect(inserted).toEqual([]);
		expect(notices).toEqual(['buffer_full']);
	});

	it('error routes to the matching notice kind', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('error', '[[X]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(sent).toEqual([]);
		expect(inserted).toEqual([]);
		expect(notices).toEqual(['error']);
	});

	it('an unknown result falls back to an error notice', () => {
		const sent: string[] = [];
		const inserted: string[] = [];
		const notices: InsertNoticeKind[] = [];
		applyInsertResult('bogus' as unknown as InsertResult, '[[X]]', {
			sent: (t) => sent.push(t),
			insertLocal: (t) => {
				inserted.push(t);
				return true;
			},
			notice: (k) => notices.push(k),
		});
		expect(sent).toEqual([]);
		expect(inserted).toEqual([]);
		expect(notices).toEqual(['error']);
	});

	it('not_recording never calls the sent handler', () => {
		let sentCalled = false;
		applyInsertResult('not_recording', '[[Y]]', {
			sent: () => {
				sentCalled = true;
			},
			insertLocal: () => true,
			notice: () => {},
		});
		expect(sentCalled).toBe(false);
	});
});
