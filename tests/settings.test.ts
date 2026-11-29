import { describe, expect, it } from 'bun:test';
import {
	DEFAULT_SETTINGS,
	mergeSettings,
	nextSortMode,
	SORT_MODES,
	sortModeLabel,
	type SortMode,
} from '../src/settings-core';

describe('nextSortMode', () => {
	const asMode = (value: unknown): SortMode => value as SortMode;

	it('cycles position → frequency → frequency-combined and back', () => {
		let mode: SortMode = 'position';
		mode = nextSortMode(mode);
		expect(mode).toBe('frequency');
		mode = nextSortMode(mode);
		expect(mode).toBe('frequency-combined');
		mode = nextSortMode(mode);
		expect(mode).toBe('position');
	});

	it('survives persistence round-trips for all three modes', () => {
		for (const mode of SORT_MODES) {
			expect(mergeSettings({ sortMode: mode }).sortMode).toBe(mode);
		}
	});

	it('unknown inputs fall back to position', () => {
		expect(nextSortMode(asMode('recent'))).toBe('position');
		expect(nextSortMode(asMode(123))).toBe('position');
		expect(nextSortMode(asMode('POSITION'))).toBe('position');
		expect(nextSortMode(asMode(null))).toBe('position');
		expect(nextSortMode(asMode(true))).toBe('position');
	});

	it('a persisted unknown value still falls back to position', () => {
		expect(mergeSettings({ sortMode: 'recent' }).sortMode).toBe('position');
		expect(mergeSettings({ sortMode: 123 }).sortMode).toBe('position');
		expect(mergeSettings({ sortMode: true }).sortMode).toBe('position');
		expect(mergeSettings({ sortMode: null }).sortMode).toBe('position');
	});
});

describe('sortModeLabel', () => {
	it('labels each mode exactly', () => {
		expect(sortModeLabel('position')).toBe('Position order');
		expect(sortModeLabel('frequency')).toBe('Frequency order');
		expect(sortModeLabel('frequency-combined')).toBe('Combined order');
	});
});

describe('mergeSettings', () => {
	it('returns defaults for empty input', () => {
		expect(mergeSettings({})).toEqual(DEFAULT_SETTINGS);
	});

	it('returns defaults for non-object input', () => {
		expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(mergeSettings('oops')).toEqual(DEFAULT_SETTINGS);
	});

	it('merges partial settings and drops unknown keys', () => {
		const result = mergeSettings({ port: '99999', secret: 'abc', extra: true });
		expect(result).toEqual({
			port: 99999,
			secret: 'abc',
			insertStyle: 'wikilink',
			showCurrentNote: true,
			showSameFolder: true,
			showVaultWide: true,
			linkFilters: '',
			aliasMode: 'used',
			sortMode: 'position',
			displayTheme: 'chips',
		});
		expect(result).not.toHaveProperty('extra');
	});

	it('reverts bad port to default', () => {
		expect(mergeSettings({ port: -5 }).port).toBe(DEFAULT_SETTINGS.port);
		expect(mergeSettings({ port: 'not-a-number' }).port).toBe(DEFAULT_SETTINGS.port);
		expect(mergeSettings({ port: 0 }).port).toBe(DEFAULT_SETTINGS.port);
	});

	it('coerces valid port strings', () => {
		expect(mergeSettings({ port: '12345' }).port).toBe(12345);
	});

	describe('panel section toggles', () => {
		it('defaults all panel toggles to true', () => {
			const result = mergeSettings({});
			expect(result.showCurrentNote).toBe(true);
			expect(result.showSameFolder).toBe(true);
			expect(result.showVaultWide).toBe(true);
		});

		it('preserves valid boolean panel toggles', () => {
			const result = mergeSettings({
				showCurrentNote: false,
				showSameFolder: false,
				showVaultWide: false,
			});
			expect(result.showCurrentNote).toBe(false);
			expect(result.showSameFolder).toBe(false);
			expect(result.showVaultWide).toBe(false);
		});

		it('coerces non-boolean panel toggles to true', () => {
			expect(mergeSettings({ showCurrentNote: 'yes' }).showCurrentNote).toBe(true);
			expect(mergeSettings({ showSameFolder: 1 }).showSameFolder).toBe(true);
			expect(mergeSettings({ showVaultWide: null }).showVaultWide).toBe(true);
			expect(mergeSettings({ showCurrentNote: undefined }).showCurrentNote).toBe(true);
		});
	});

	describe('sortMode', () => {
		it('defaults to position', () => {
			expect(mergeSettings({}).sortMode).toBe('position');
			expect(DEFAULT_SETTINGS.sortMode).toBe('position');
		});

		it('preserves a valid frequency value', () => {
			expect(mergeSettings({ sortMode: 'frequency' }).sortMode).toBe('frequency');
			expect(mergeSettings({ sortMode: 'position' }).sortMode).toBe('position');
		});

		it('preserves a valid frequency-combined value', () => {
			expect(mergeSettings({ sortMode: 'frequency-combined' }).sortMode).toBe('frequency-combined');
		});

		it('coerces invalid strings to position', () => {
			expect(mergeSettings({ sortMode: 'recent' }).sortMode).toBe('position');
			expect(mergeSettings({ sortMode: 'POSITION' }).sortMode).toBe('position');
		});

		it('coerces non-string values to position', () => {
			expect(mergeSettings({ sortMode: 123 }).sortMode).toBe('position');
			expect(mergeSettings({ sortMode: true }).sortMode).toBe('position');
			expect(mergeSettings({ sortMode: null }).sortMode).toBe('position');
		});
	});

	describe('displayTheme', () => {
		it('defaults to chips', () => {
			expect(mergeSettings({}).displayTheme).toBe('chips');
			expect(DEFAULT_SETTINGS.displayTheme).toBe('chips');
		});

		it('preserves valid spine and cards values', () => {
			expect(mergeSettings({ displayTheme: 'spine' }).displayTheme).toBe('spine');
			expect(mergeSettings({ displayTheme: 'cards' }).displayTheme).toBe('cards');
			expect(mergeSettings({ displayTheme: 'chips' }).displayTheme).toBe('chips');
		});

		it('coerces invalid strings to chips', () => {
			expect(mergeSettings({ displayTheme: 'classic' }).displayTheme).toBe('chips');
			expect(mergeSettings({ displayTheme: 'CARDS' }).displayTheme).toBe('chips');
			expect(mergeSettings({ displayTheme: 'B' }).displayTheme).toBe('chips');
		});

		it('coerces non-string values to chips', () => {
			expect(mergeSettings({ displayTheme: 123 }).displayTheme).toBe('chips');
			expect(mergeSettings({ displayTheme: null }).displayTheme).toBe('chips');
			expect(mergeSettings({ displayTheme: true }).displayTheme).toBe('chips');
		});
	});

	describe('linkFilters', () => {
		it('defaults to an empty string', () => {
			expect(mergeSettings({}).linkFilters).toBe('');
			expect(DEFAULT_SETTINGS.linkFilters).toBe('');
		});

		it('preserves a valid string', () => {
			expect(mergeSettings({ linkFilters: 'Char - , Worldbuilding/' }).linkFilters).toBe(
				'Char - , Worldbuilding/',
			);
		});

		it('coerces non-string values to an empty string', () => {
			expect(mergeSettings({ linkFilters: 123 }).linkFilters).toBe('');
			expect(mergeSettings({ linkFilters: true }).linkFilters).toBe('');
			expect(mergeSettings({ linkFilters: null }).linkFilters).toBe('');
			expect(mergeSettings({ linkFilters: ['Char - '] }).linkFilters).toBe('');
		});
	});
});
