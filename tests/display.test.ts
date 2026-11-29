import { describe, expect, it } from 'bun:test';
import {
	basenameOfTarget,
	extractUsedAliases,
	filterAliases,
	groupCollisions,
	insertTargetFor,
	mergeCurrentAndFolderRows,
	parentDirOf,
	parseLinkFilters,
	targetMatchesFilters,
	trimFilterFromBasename,
} from '../src/display';

describe('basenameOfTarget', () => {
	it('strips .md and returns the last segment', () => {
		expect(basenameOfTarget('Worldbuilding/Chars/Char - B.md')).toBe('Char - B');
	});

	it('handles nested paths without .md', () => {
		expect(basenameOfTarget('A/B/C/D')).toBe('D');
	});

	it('handles root-level files', () => {
		expect(basenameOfTarget('Note.md')).toBe('Note');
	});

	it('handles root-level files without extension', () => {
		expect(basenameOfTarget('Note')).toBe('Note');
	});
});

describe('parentDirOf', () => {
	it('returns the parent folder for a nested path', () => {
		expect(parentDirOf('Worldbuilding/Chars/Char - B.md')).toBe('Worldbuilding/Chars');
	});

	it('returns empty string for root-level files', () => {
		expect(parentDirOf('Note.md')).toBe('');
	});

	it('strips .md when computing parent', () => {
		expect(parentDirOf('Folder/Note.md')).toBe('Folder');
	});
});

describe('groupCollisions', () => {
	it('flags basenames that appear on more than one distinct path', () => {
		const paths = [
			'Worldbuilding/Chars/Char - B.md',
			'Worldbuilding/Places/Char - B.md',
			'Other/Unique.md',
		];
		expect(groupCollisions(paths)).toEqual(new Set(['Char - B']));
	});

	it('does not flag a single occurrence', () => {
		expect(groupCollisions(['Only/Note.md'])).toEqual(new Set());
	});

	it('does not flag same-name directories as collisions when the paths differ', () => {
		const paths = [
			'Worldbuilding/Chars/Char - B.md',
			'Worldbuilding/Places/Char - B.md',
			'Worldbuilding/Others/Char - B.md',
		];
		expect(groupCollisions(paths)).toEqual(new Set(['Char - B']));
	});

	it('uses exact basename match, not lowercase', () => {
		const paths = ['Folder/Foo.md', 'Folder/foo.md'];
		expect(groupCollisions(paths)).toEqual(new Set());
	});
});

describe('insertTargetFor', () => {
	it('returns basename only when there is no collision', () => {
		expect(insertTargetFor('World Building/Char - Si Lian.md', new Set())).toBe('Char - Si Lian');
	});

	it('keeps the full path (without .md) when the basename collides vault-wide', () => {
		expect(insertTargetFor('World Building/Char - Si Lian.md', new Set(['Char - Si Lian']))).toBe(
			'World Building/Char - Si Lian',
		);
	});

	it('strips .md from root-level targets on collision', () => {
		expect(insertTargetFor('Note.md', new Set(['Note']))).toBe('Note');
	});

	it('keeps the extension for non-md targets without collision', () => {
		expect(insertTargetFor('Assets/img.png', new Set())).toBe('img.png');
	});

	it('keeps the full path for non-md targets on collision', () => {
		expect(insertTargetFor('Assets/img.png', new Set(['img.png']))).toBe('Assets/img.png');
	});
});

describe('filterAliases', () => {
	it('returns aliases unchanged when none match the basename', () => {
		expect(filterAliases(['One', 'Two'], 'Note.md')).toEqual(['One', 'Two']);
	});

	it('skips an alias identical (case-insensitive) to the note basename', () => {
		expect(filterAliases(['note', 'Alias'], 'folder/Note.md')).toEqual(['Alias']);
	});

	it('dedupes aliases case-insensitively and keeps the first occurrence', () => {
		expect(filterAliases(['Alpha', 'alpha', 'Beta'], 'Note.md')).toEqual(['Alpha', 'Beta']);
	});

	it('drops empty or non-string aliases', () => {
		expect(filterAliases(['Ok', '', null, 'Ok'], 'Note.md')).toEqual(['Ok']);
	});
});

describe('extractUsedAliases', () => {
	it('extracts aliases from piped wikilinks', () => {
		expect(extractUsedAliases(['[[Target|Alias]]', '[[Other|Second]]'])).toEqual(
			new Set(['alias', 'second']),
		);
	});

	it('ignores links without a pipe', () => {
		expect(extractUsedAliases(['[[Target]]', '[[Other|Alias]]'])).toEqual(new Set(['alias']));
	});

	it('handles multi-pipe originals by taking after first pipe to last ]] ', () => {
		expect(extractUsedAliases(['[[Path|Sub|alias]]'])).toEqual(new Set(['sub|alias']));
	});

	it('trims aliases and drops empty ones', () => {
		expect(extractUsedAliases(['[[T|  spaced  ]]', '[[T|]]'])).toEqual(new Set(['spaced']));
	});

	it('returns an empty set for non-string values', () => {
		expect(extractUsedAliases([null, undefined, 123] as unknown as string[])).toEqual(new Set());
	});
});

describe('filterAliases with usedAliases', () => {
	it('returns only aliases in the used set when usedAliases is provided', () => {
		expect(filterAliases(['Alpha', 'Beta', 'Gamma'], 'Note.md', new Set(['beta']))).toEqual(['Beta']);
	});

	it('still skips aliases matching the basename even when in used set', () => {
		expect(filterAliases(['Note', 'Alias'], 'Note.md', new Set(['note', 'alias']))).toEqual(['Alias']);
	});

	it('dedupes aliases within the used set', () => {
		expect(filterAliases(['One', 'one', 'Two'], 'Note.md', new Set(['one', 'two']))).toEqual([
			'One',
			'Two',
		]);
	});
});

describe('parseLinkFilters', () => {
	it('splits on comma, trims, drops empties, and lowercases', () => {
		expect(parseLinkFilters('Char - , Worldbuilding/')).toEqual(['char -', 'worldbuilding/']);
	});

	it('returns an empty array for an empty string', () => {
		expect(parseLinkFilters('')).toEqual([]);
	});

	it('returns an empty array for a whitespace-only string', () => {
		expect(parseLinkFilters('   , ,  ')).toEqual([]);
	});

	it('handles a single filter', () => {
		expect(parseLinkFilters('Char - ')).toEqual(['char -']);
	});
});

describe('targetMatchesFilters', () => {
	it('returns true when empty filters', () => {
		expect(targetMatchesFilters('Worldbuilding/Chars/Char - B.md', [])).toBe(true);
	});

	it('matches case-insensitively on basename', () => {
		expect(targetMatchesFilters('Worldbuilding/Chars/Char - B.md', ['char -'])).toBe(true);
	});

	it('matches on full path', () => {
		expect(targetMatchesFilters('Worldbuilding/Chars/Char - B.md', ['worldbuilding/'])).toBe(true);
	});

	it('returns false when neither basename nor path matches', () => {
		expect(targetMatchesFilters('Worldbuilding/Chars/Char - B.md', ['places/'])).toBe(false);
	});

	it('matches any of multiple filters', () => {
		expect(targetMatchesFilters('Worldbuilding/Chars/Char - B.md', ['places/', 'char -'])).toBe(true);
	});
});

describe('mergeCurrentAndFolderRows', () => {
	it('puts current-note links first with folder counts, then folder-only links', () => {
		const current = ['Zeta.md', 'Alpha.md', 'Beta.md'];
		const folder = [
			{ target: 'Beta.md', count: 5 },
			{ target: 'Gamma.md', count: 4 },
			{ target: 'Alpha.md', count: 4 },
		];
		expect(mergeCurrentAndFolderRows(current, folder)).toEqual([
			{ target: 'Beta.md', count: 5, fromCurrent: true },
			{ target: 'Alpha.md', count: 4, fromCurrent: true },
			{ target: 'Zeta.md', count: 0, fromCurrent: true },
			{ target: 'Gamma.md', count: 4, fromCurrent: false },
		]);
	});

	it('sorts current-note links by folder count desc then basename alpha', () => {
		const current = ['B.md', 'A.md'];
		const folder = [
			{ target: 'A.md', count: 2 },
			{ target: 'B.md', count: 2 },
		];
		const result = mergeCurrentAndFolderRows(current, folder);
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md']);
		expect(result.every((r) => r.fromCurrent)).toBe(true);
	});

	it('returns only folder rows when current list is empty', () => {
		const folder = [
			{ target: 'Beta.md', count: 2 },
			{ target: 'Alpha.md', count: 1 },
		];
		expect(mergeCurrentAndFolderRows([], folder)).toEqual([
			{ target: 'Beta.md', count: 2, fromCurrent: false },
			{ target: 'Alpha.md', count: 1, fromCurrent: false },
		]);
	});

	it('returns only current rows when folder list is empty', () => {
		expect(mergeCurrentAndFolderRows(['A.md', 'B.md'], [])).toEqual([
			{ target: 'A.md', count: 0, fromCurrent: true },
			{ target: 'B.md', count: 0, fromCurrent: true },
		]);
	});

	it('orders current rows by position desc, overriding folder counts', () => {
		const current = ['Beta.md', 'Alpha.md'];
		const folder = [
			{ target: 'Beta.md', count: 9 },
			{ target: 'Alpha.md', count: 1 },
		];
		const positions = new Map([
			['Alpha.md', 100],
			['Beta.md', 20],
		]);
		const result = mergeCurrentAndFolderRows(current, folder, positions);
		expect(result.map((r) => r.target)).toEqual(['Alpha.md', 'Beta.md']);
		expect(result.map((r) => r.count)).toEqual([1, 9]);
	});

	it('keeps missing-position current targets ahead of folder-only rows', () => {
		const current = ['Ghost.md', 'Alpha.md'];
		const folder = [
			{ target: 'Beta.md', count: 5 },
			{ target: 'Alpha.md', count: 2 },
		];
		const positions = new Map([['Alpha.md', 10]]);
		const result = mergeCurrentAndFolderRows(current, folder, positions);
		expect(result.map((r) => r.target)).toEqual(['Alpha.md', 'Ghost.md', 'Beta.md']);
		expect(result.filter((r) => r.fromCurrent).map((r) => r.target)).toEqual([
			'Alpha.md',
			'Ghost.md',
		]);
	});

	it('breaks equal positions by basename alpha and keeps folder rows count-desc', () => {
		const current = ['B.md', 'A.md'];
		const folder = [
			{ target: 'Gamma.md', count: 7 },
			{ target: 'Zeta.md', count: 3 },
		];
		const positions = new Map([
			['A.md', 5],
			['B.md', 5],
		]);
		const result = mergeCurrentAndFolderRows(current, folder, positions);
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md', 'Gamma.md', 'Zeta.md']);
	});

	it('keeps the legacy folder-count order when positions is omitted', () => {
		const current = ['Zeta.md', 'Alpha.md', 'Beta.md'];
		const folder = [
			{ target: 'Beta.md', count: 5 },
			{ target: 'Alpha.md', count: 4 },
		];
		const result = mergeCurrentAndFolderRows(current, folder);
		expect(result.map((r) => r.target)).toEqual(['Beta.md', 'Alpha.md', 'Zeta.md']);
	});
});

describe('trimFilterFromBasename', () => {
	it('trims a front match', () => {
		expect(trimFilterFromBasename('Char - B', ['char - '])).toBe('B');
	});

	it('trims a mid match', () => {
		expect(trimFilterFromBasename('Alpha-Beta-Gamma', ['beta-'])).toBe('Alpha-Gamma');
	});

	it('leaves the basename unchanged when there is no match', () => {
		expect(trimFilterFromBasename('Note', ['xyz'])).toBe('Note');
	});

	it('falls back to the full basename when the remainder is empty', () => {
		expect(trimFilterFromBasename('Chapter - ', ['chapter - '])).toBe('Chapter - ');
	});

	it('cleans up leading separators left after trimming', () => {
		expect(trimFilterFromBasename('Char - B', ['char'])).toBe('B');
	});

	it('leaves the basename unchanged for a path-only filter match', () => {
		expect(trimFilterFromBasename('B', ['chars/'])).toBe('B');
	});

	it('picks the longest filter when multiple filters start at the same index', () => {
		expect(trimFilterFromBasename('FooBarBaz', ['foo', 'foobar'])).toBe('Baz');
	});
});
