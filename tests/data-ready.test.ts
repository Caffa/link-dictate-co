import { describe, expect, it } from 'bun:test';
import {
	collectRefreshReadPaths,
	collectSameFolderSourcePaths,
	createDataGate,
	isDataReady,
} from '../src/data-ready';
import type { DataGateClock } from '../src/data-ready';
import type { DataReadyProbe } from '../src/data-ready';

describe('collectSameFolderSourcePaths', () => {
	it('matches same folder entries and excludes currentPath', () => {
		const resolved = {
			'notes/a.md': {},
			'notes/b.md': {},
			'other/c.md': {},
		} as Record<string, Record<string, number>>;
		expect(collectSameFolderSourcePaths(resolved, 'notes/a.md')).toEqual(['notes/b.md']);
	});

	it('no current note yields no folder context', () => {
		const resolved = {
			'foo.md': {},
			'bar.md': {},
			'sub/baz.md': {},
		} as Record<string, Record<string, number>>;
		expect(collectSameFolderSourcePaths(resolved, '')).toEqual([]);
	});

	it('handles root folder with empty parent', () => {
		const resolved = {
			'foo.md': {},
			'bar.md': {},
			'sub/baz.md': {},
		} as Record<string, Record<string, number>>;
		expect(collectSameFolderSourcePaths(resolved, 'root-note.md')).toEqual(['foo.md', 'bar.md']);
	});

	it('does not include nested subfolder files', () => {
		const resolved = {
			'a/y.md': {},
			'a/sub/x.md': {},
			'z.md': {},
		} as Record<string, Record<string, number>>;
		expect(collectSameFolderSourcePaths(resolved, 'a/y.md')).toEqual([]);
	});
});

describe('collectRefreshReadPaths', () => {
	it('includes currentPath when non-empty and drops empty', () => {
		expect(
			collectRefreshReadPaths({
				currentPath: 'notes/a.md',
				aliasMode: 'all',
				sameFolderPaths: [],
				rowTargets: [],
			}),
		).toEqual(['notes/a.md']);
		expect(
			collectRefreshReadPaths({
				currentPath: '',
				aliasMode: 'all',
				sameFolderPaths: [],
				rowTargets: [],
			}),
		).toEqual([]);
	});

	it('includes sameFolderPaths only for aliasMode used', () => {
		const input = {
			currentPath: 'notes/a.md',
			sameFolderPaths: ['notes/b.md'],
			rowTargets: [],
		};
		expect(collectRefreshReadPaths({ ...input, aliasMode: 'used' })).toContain('notes/b.md');
		const allResult = collectRefreshReadPaths({ ...input, aliasMode: 'all' });
		expect(allResult).not.toContain('notes/b.md');
	});

	it('includes rowTargets and dedupes currentPath', () => {
		const result = collectRefreshReadPaths({
			currentPath: 'notes/a.md',
			aliasMode: 'all',
			sameFolderPaths: [],
			rowTargets: ['notes/a.md', 'notes/c.md'],
		});
		expect(result.sort()).toEqual(['notes/a.md', 'notes/c.md']);
	});
});

describe('isDataReady', () => {
	function probe(map: Record<string, { status: 'missing' | 'md' | 'other'; cache: unknown }>): DataReadyProbe {
		return {
			cacheOf: (p) => map[p]?.cache,
			statusOf: (p) => map[p]?.status ?? 'missing',
		};
	}

	it('returns true for empty paths', () => {
		expect(isDataReady([], probe({}))).toBe(true);
	});

	it('returns true when all cached', () => {
		expect(isDataReady(['a.md'], probe({ 'a.md': { status: 'md', cache: { frontmatter: {} } } }))).toBe(true);
	});

	it('returns false for md with null cache', () => {
		expect(isDataReady(['a.md'], probe({ 'a.md': { status: 'md', cache: null } }))).toBe(false);
	});

	it('returns false for md with undefined cache', () => {
		expect(isDataReady(['a.md'], probe({ 'a.md': { status: 'md', cache: undefined } }))).toBe(false);
	});

	it('returns true for missing with null cache', () => {
		expect(isDataReady(['ghost.md'], probe({ 'ghost.md': { status: 'missing', cache: null } }))).toBe(true);
	});

	it('returns true for other with null cache', () => {
		expect(isDataReady(['img.png'], probe({ 'img.png': { status: 'other', cache: null } }))).toBe(true);
	});

	it('returns false if one bad among many', () => {
		expect(
			isDataReady(
				['a.md', 'b.md'],
				probe({
					'a.md': { status: 'md', cache: { x: 1 } },
					'b.md': { status: 'md', cache: null },
				}),
			),
		).toBe(false);
	});

	it('returns true when cache present without frontmatter', () => {
		expect(isDataReady(['a.md'], probe({ 'a.md': { status: 'md', cache: {} } }))).toBe(true);
	});
});

describe('createDataGate', () => {
	function makeClock(initial = 0) {
		let t = initial;
		const scheduled: { delay: number; fn: () => void; cancelled: boolean }[] = [];
		const clock: DataGateClock = {
			now: () => t,
			schedule: (fn, delayMs) => {
				const entry = { delay: delayMs, fn, cancelled: false };
				scheduled.push(entry);
				return () => {
					entry.cancelled = true;
				};
			},
		};
		return {
			clock,
			setTime: (v: number) => {
				t = v;
			},
			scheduled,
		};
	}

	it('ready on first decide returns ready, nothing scheduled, state cleared', () => {
		const { clock, scheduled } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		const d = gate.decide(true, ['a.md'], () => {});
		expect(d).toBe('ready');
		expect(scheduled.length).toBe(0);
		// state cleared: a subsequent defer creates fresh window
	});

	it('not ready returns defer with one retry at retryDelayMs; firing calls onRetry once', () => {
		const { clock, scheduled } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		let calls = 0;
		const d = gate.decide(false, ['a.md'], () => {
			calls++;
		});
		expect(d).toBe('defer');
		expect(scheduled.length).toBe(1);
		expect(scheduled[0]!.delay).toBe(500);
		scheduled[0]!.fn();
		expect(calls).toBe(1);
	});

	it('supersede cancels previous pending retry; only latest fires', () => {
		const { clock, scheduled } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		let firstCalls = 0;
		let secondCalls = 0;
		gate.decide(false, ['a.md'], () => {
			firstCalls++;
		});
		gate.decide(false, ['a.md'], () => {
			secondCalls++;
		});
		expect(scheduled.length).toBe(2);
		// fire both; first should be no-op due to supersede
		scheduled[0]!.fn();
		scheduled[1]!.fn();
		expect(firstCalls).toBe(0);
		expect(secondCalls).toBe(1);
	});

	it('deadline keying: fresh window for a new demand set', () => {
		const { clock, setTime } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 9000, retryDelayMs: 500 });
		setTime(9000);
		expect(gate.decide(false, ['a.md'], () => {})).toBe('defer');
		setTime(11000);
		expect(gate.decide(false, ['b.md'], () => {})).toBe('defer');
		setTime(20000);
		expect(gate.decide(false, ['b.md'], () => {})).toBe('expired');
	});

	it('same-signature after expiry returns expired, nothing scheduled', () => {
		const { clock, scheduled, setTime } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		setTime(9000);
		gate.decide(false, ['a.md'], () => {});
		setTime(200000);
		const before = scheduled.length;
		const d = gate.decide(false, ['a.md'], () => {});
		expect(d).toBe('expired');
		expect(scheduled.length).toBe(before);
	});

	it('ready clears state then fresh stuck set defers', () => {
		const { clock, setTime } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		setTime(0);
		gate.decide(false, ['b.md'], () => {});
		setTime(100000);
		expect(gate.decide(false, ['b.md'], () => {})).toBe('expired');
		expect(gate.decide(true, ['b.md'], () => {})).toBe('ready');
		setTime(100000);
		expect(gate.decide(false, ['c.md'], () => {})).toBe('defer');
	});

	it('cancel stops a pending retry; firing stored callback does nothing', () => {
		const { clock, scheduled } = makeClock();
		const gate = createDataGate(clock, { maxWaitMs: 10000, retryDelayMs: 500 });
		let calls = 0;
		gate.decide(false, ['a.md'], () => {
			calls++;
		});
		gate.cancel();
		if (scheduled[0]) scheduled[0]!.fn();
		expect(calls).toBe(0);
	});
});
