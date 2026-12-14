import { describe, expect, it } from 'bun:test';
import {
	collectRefreshReadPaths,
	collectSameFolderSourcePaths,
	isDataReady,
} from '../src/data-ready';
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

	it('handles root folder with empty parent', () => {
		const resolved = {
			'foo.md': {},
			'bar.md': {},
			'sub/baz.md': {},
		} as Record<string, Record<string, number>>;
		expect(collectSameFolderSourcePaths(resolved, '')).toEqual(['foo.md', 'bar.md']);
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