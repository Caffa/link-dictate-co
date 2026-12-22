import { describe, expect, it } from 'bun:test';
import {
	basenameOfTarget,
	extractUsedAliases,
	filterAliases,
	groupCollisions,
	initialsOf,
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
	it('orders current rows by position desc, overriding folder counts', () => {
		const current = new Map([
			['Beta.md', 0],
			['Alpha.md', 0],
		]);
		const folder = [
			{ target: 'Beta.md', count: 9 },
			{ target: 'Alpha.md', count: 1 },
		];
		const positions = new Map([
			['Alpha.md', 100],
			['Beta.md', 20],
		]);
		const result = mergeCurrentAndFolderRows(current, folder, 'position', positions);
		expect(result.map((r) => r.target)).toEqual(['Alpha.md', 'Beta.md']);
		expect(result.map((r) => r.count)).toEqual([1, 9]);
	});

	it('ignores heavy own counts when ranking by position', () => {
		const current = new Map([
			['Beta.md', 99],
			['Alpha.md', 1],
		]);
		const positions = new Map([
			['Alpha.md', 10],
			['Beta.md', 2],
		]);
		const result = mergeCurrentAndFolderRows(current, [], 'position', positions);
		expect(result.map((r) => r.target)).toEqual(['Alpha.md', 'Beta.md']);
	});

	it('badges position-mode rows with own + folder counts', () => {
		const current = new Map([
			['A.md', 2],
			['B.md', 0],
		]);
		const folder = [
			{ target: 'A.md', count: 0 },
			{ target: 'B.md', count: 9 },
		];
		const positions = new Map([
			['A.md', 2],
			['B.md', 1],
		]);
		const result = mergeCurrentAndFolderRows(current, folder, 'position', positions);
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md']);
		expect(result.map((r) => r.count)).toEqual([2, 9]);
	});

	it('treats missing positions as an empty map in position mode', () => {
		const current = new Map([
			['B.md', 50],
			['A.md', 2],
		]);
		const result = mergeCurrentAndFolderRows(current, [], 'position');
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md']);
	});

	it('keeps missing-position current targets ahead of folder-only rows', () => {
		const current = new Map([
			['Ghost.md', 0],
			['Alpha.md', 0],
		]);
		const folder = [
			{ target: 'Beta.md', count: 5 },
			{ target: 'Alpha.md', count: 2 },
		];
		const positions = new Map([['Alpha.md', 10]]);
		const result = mergeCurrentAndFolderRows(current, folder, 'position', positions);
		expect(result.map((r) => r.target)).toEqual(['Alpha.md', 'Ghost.md', 'Beta.md']);
		expect(result.filter((r) => r.fromCurrent).map((r) => r.target)).toEqual([
			'Alpha.md',
			'Ghost.md',
		]);
	});

	it('breaks equal positions by basename alpha and keeps folder rows count-desc', () => {
		const current = new Map([
			['B.md', 0],
			['A.md', 0],
		]);
		const folder = [
			{ target: 'Gamma.md', count: 7 },
			{ target: 'Zeta.md', count: 3 },
		];
		const positions = new Map([
			['A.md', 5],
			['B.md', 5],
		]);
		const result = mergeCurrentAndFolderRows(current, folder, 'position', positions);
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md', 'Gamma.md', 'Zeta.md']);
	});

	it('ranks by own count first, even when folder counts are much heavier', () => {
		const current = new Map([
			['B.md', 3],
			['A.md', 4],
		]);
		const folder = [
			{ target: 'B.md', count: 50 },
			{ target: 'A.md', count: 0 },
		];
		const result = mergeCurrentAndFolderRows(current, folder, 'frequency');
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md']);
		expect(result.map((r) => r.count)).toEqual([4, 53]);
	});

	it('breaks own-count ties by folder count, overriding basename alpha', () => {
		const current = new Map([
			['A.md', 2],
			['B.md', 2],
			['C.md', 2],
		]);
		const folder = [
			{ target: 'C.md', count: 0 },
			{ target: 'A.md', count: 1 },
			{ target: 'B.md', count: 3 },
		];
		const result = mergeCurrentAndFolderRows(current, folder, 'frequency');
		expect(result.map((r) => r.target)).toEqual(['B.md', 'A.md', 'C.md']);
		expect(result.map((r) => r.count)).toEqual([5, 3, 2]);
	});

	it('badges current rows with own + folder and folder-only rows with folder count', () => {
		const current = new Map([['Current.md', 2]]);
		const folder = [
			{ target: 'Current.md', count: 3 },
			{ target: 'Other.md', count: 5 },
		];
		const result = mergeCurrentAndFolderRows(current, folder, 'frequency');
		expect(result).toEqual([
			{ target: 'Current.md', count: 5, fromCurrent: true },
			{ target: 'Other.md', count: 5, fromCurrent: false },
		]);
	});

	it('returns only folder rows when current counts are empty', () => {
		const folder = [
			{ target: 'Beta.md', count: 2 },
			{ target: 'Alpha.md', count: 1 },
		];
		expect(mergeCurrentAndFolderRows(new Map(), folder, 'frequency')).toEqual([
			{ target: 'Beta.md', count: 2, fromCurrent: false },
			{ target: 'Alpha.md', count: 1, fromCurrent: false },
		]);
	});

	it('returns only current rows when the folder list is empty', () => {
		const current = new Map([
			['B.md', 2],
			['A.md', 1],
		]);
		expect(mergeCurrentAndFolderRows(current, [], 'frequency')).toEqual([
			{ target: 'B.md', count: 2, fromCurrent: true },
			{ target: 'A.md', count: 1, fromCurrent: true },
		]);
	});

	it('ranks combined mode by the own + folder sum, breaking ties by basename alpha', () => {
		const current = new Map([
			['B.md', 4],
			['A.md', 2],
		]);
		const folder = [
			{ target: 'A.md', count: 3 },
			{ target: 'C.md', count: 4 },
		];
		const result = mergeCurrentAndFolderRows(current, folder, 'frequency-combined');
		expect(result.map((r) => r.target)).toEqual(['A.md', 'B.md', 'C.md']);
		expect(result.map((r) => r.count)).toEqual([5, 4, 4]);
	});

	it('always orders current rows before folder-only rows regardless of totals', () => {
		const current = new Map([['A.md', 1]]);
		const folder = [{ target: 'Zeta.md', count: 80 }];
		const result = mergeCurrentAndFolderRows(current, folder, 'frequency-combined');
		expect(result.map((r) => r.target)).toEqual(['A.md', 'Zeta.md']);
		expect(result.map((r) => r.count)).toEqual([1, 80]);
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

describe('initialsOf', () => {
	it('takes the first letter of the first two words, uppercased', () => {
		expect(initialsOf('Aline Ossett')).toBe('AO');
	});

	it('uppercases lowercase names', () => {
		expect(initialsOf('aline ossett')).toBe('AO');
	});

	it('takes the first two characters of a single-word name', () => {
		expect(initialsOf('Pemberton')).toBe('PE');
	});

	it('returns a single character for a one-character name', () => {
		expect(initialsOf('X')).toBe('X');
	});

	it('handles two one-character words', () => {
		expect(initialsOf('X Y')).toBe('XY');
	});

	it('collapses repeated whitespace between words', () => {
		expect(initialsOf('Aline  Ossett')).toBe('AO');
	});

	it('trims leading and trailing whitespace', () => {
		expect(initialsOf('  Aline Ossett ')).toBe('AO');
	});

	it('splits on tabs', () => {
		expect(initialsOf('Aline\tOssett')).toBe('AO');
	});

	it('is code-point safe for CJK names', () => {
		expect(initialsOf('林秀英')).toBe('林秀');
	});

	it('keeps accented uppercase initials', () => {
		expect(initialsOf('Émile Zola')).toBe('ÉZ');
	});

	it('returns empty for an empty string', () => {
		expect(initialsOf('')).toBe('');
	});

	it('returns empty for whitespace-only input', () => {
		expect(initialsOf('   ')).toBe('');
	});

	it('keeps a leading emoji whole as one code point', () => {
		expect(initialsOf('😀 Smile')).toBe('😀S');
	});
});
