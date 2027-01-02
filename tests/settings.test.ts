import { describe, expect, it } from 'bun:test';
import {
	DEFAULT_SETTINGS,
	DISPLAY_THEMES,
	autoOpenLabel,
	displayThemeButtonLabel,
	mergeSettings,
	nextDisplayTheme,
	nextSortMode,
	nextSpineNameMode,
	pollDelayMs,
	POLL_FAST_MS,
	POLL_SLOW_MS,
	PanelOpenDecider,
	shouldOpenPanel,
	shouldStashPanel,
	SORT_MODES,
	sortModeLabel,
	spineCountsLabel,
	spineNameModeLabel,
	type DisplayTheme,
	type SortMode,
	type SpineNameMode,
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

describe('nextSpineNameMode', () => {
	const asMode = (value: unknown): SpineNameMode => value as SpineNameMode;

	it('cycles names → initials and back', () => {
		let mode: SpineNameMode = 'names';
		mode = nextSpineNameMode(mode);
		expect(mode).toBe('initials');
		mode = nextSpineNameMode(mode);
		expect(mode).toBe('names');
	});

	it('survives persistence round-trips for both modes', () => {
		for (const mode of ['names', 'initials'] as const) {
			expect(mergeSettings({ spineNameMode: mode }).spineNameMode).toBe(mode);
		}
	});

	it('unknown inputs fall back to names', () => {
		expect(nextSpineNameMode(asMode('badges'))).toBe('names');
		expect(nextSpineNameMode(asMode(123))).toBe('names');
		expect(nextSpineNameMode(asMode('NAMES'))).toBe('names');
		expect(nextSpineNameMode(asMode(null))).toBe('names');
		expect(nextSpineNameMode(asMode(true))).toBe('names');
	});
});

describe('spineNameModeLabel', () => {
	it('labels each mode exactly', () => {
		expect(spineNameModeLabel('names')).toBe('Names: names');
		expect(spineNameModeLabel('initials')).toBe('Names: initials');
	});
});

describe('spineCountsLabel', () => {
	it('labels shown and hidden counts exactly', () => {
		expect(spineCountsLabel(true)).toBe('Counts: shown');
		expect(spineCountsLabel(false)).toBe('Counts: hidden');
	});
});

describe('nextDisplayTheme', () => {
	const asMode = (value: unknown): DisplayTheme => value as DisplayTheme;

	it('cycles chips → spine → cards and wraps back to chips', () => {
		let mode: DisplayTheme = 'chips';
		mode = nextDisplayTheme(mode);
		expect(mode).toBe('spine');
		mode = nextDisplayTheme(mode);
		expect(mode).toBe('cards');
		mode = nextDisplayTheme(mode);
		expect(mode).toBe('chips');
	});

	it('survives persistence round-trips for all three themes', () => {
		for (const mode of DISPLAY_THEMES) {
			expect(mergeSettings({ displayTheme: mode }).displayTheme).toBe(mode);
		}
	});

	it('unknown inputs fall back to chips', () => {
		expect(nextDisplayTheme(asMode('numbers'))).toBe('chips');
		expect(nextDisplayTheme(asMode(123))).toBe('chips');
		expect(nextDisplayTheme(asMode('CHIPS'))).toBe('chips');
		expect(nextDisplayTheme(asMode(null))).toBe('chips');
		expect(nextDisplayTheme(asMode(true))).toBe('chips');
	});
});

describe('displayThemeButtonLabel', () => {
	it('labels each theme exactly', () => {
		expect(displayThemeButtonLabel('chips')).toBe('Theme: chips');
		expect(displayThemeButtonLabel('spine')).toBe('Theme: spine');
		expect(displayThemeButtonLabel('cards')).toBe('Theme: cards');
	});
});

describe('shouldOpenPanel', () => {
	it('opens on the first recording seen (undefined previous state)', () => {
		expect(shouldOpenPanel(undefined, 'recording', true)).toBe(true);
	});

	it('opens on idle → recording transitions', () => {
		expect(shouldOpenPanel('idle', 'recording', true)).toBe(true);
	});

	it('opens on unauthorized → recording transitions', () => {
		expect(shouldOpenPanel('unauthorized', 'recording', true)).toBe(true);
	});

	it('opens on down → recording transitions', () => {
		expect(shouldOpenPanel('down', 'recording', true)).toBe(true);
	});

	it('does not re-open while recording continues', () => {
		expect(shouldOpenPanel('recording', 'recording', true)).toBe(false);
	});

	it('never opens for non-recording states', () => {
		expect(shouldOpenPanel('recording', 'idle', true)).toBe(false);
		expect(shouldOpenPanel('down', 'idle', true)).toBe(false);
		expect(shouldOpenPanel('idle', 'idle', true)).toBe(false);
		expect(shouldOpenPanel(undefined, 'idle', true)).toBe(false);
		expect(shouldOpenPanel(undefined, 'unauthorized', true)).toBe(false);
		expect(shouldOpenPanel(undefined, 'down', true)).toBe(false);
	});

	it('never opens for router recordings', () => {
		expect(shouldOpenPanel('idle', 'router_recording', true)).toBe(false);
		expect(shouldOpenPanel(undefined, 'router_recording', true)).toBe(false);
		expect(shouldOpenPanel('down', 'router_recording', true)).toBe(false);
		expect(shouldOpenPanel('recording', 'router_recording', true)).toBe(false);
	});

	it('opens when a direct recording follows a router recording', () => {
		expect(shouldOpenPanel('router_recording', 'recording', true)).toBe(true);
	});

	it('does nothing when disabled', () => {
		expect(shouldOpenPanel(undefined, 'recording', false)).toBe(false);
		expect(shouldOpenPanel('idle', 'recording', false)).toBe(false);
		expect(shouldOpenPanel('recording', 'recording', false)).toBe(false);
	});
});

describe('shouldStashPanel', () => {
	it('stashes on recording → idle when enabled', () => {
		expect(shouldStashPanel('recording', 'idle', true)).toBe(true);
	});

	it('does nothing when disabled', () => {
		expect(shouldStashPanel('recording', 'idle', false)).toBe(false);
	});

	it('does nothing with an undefined previous state', () => {
		expect(shouldStashPanel(undefined, 'idle', true)).toBe(false);
	});

	it('does not stash on idle → idle', () => {
		expect(shouldStashPanel('idle', 'idle', true)).toBe(false);
	});

	it('does not stash on recording → unauthorized', () => {
		expect(shouldStashPanel('recording', 'unauthorized', true)).toBe(false);
	});

	it('does not stash on recording → down', () => {
		expect(shouldStashPanel('recording', 'down', true)).toBe(false);
	});

	it('does not stash on recording → recording', () => {
		expect(shouldStashPanel('recording', 'recording', true)).toBe(false);
	});

	it('does not stash when a router recording ends', () => {
		expect(shouldStashPanel('router_recording', 'idle', true)).toBe(false);
	});

	it('does not stash on recording → router_recording', () => {
		expect(shouldStashPanel('recording', 'router_recording', true)).toBe(false);
	});
});

describe('PanelOpenDecider', () => {
	it('opens on the first recording sample a fresh decider sees', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('does not re-open on the next sample of the same recording', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: false, stash: false });
	});

	it('opens again on the second recording after an idle gap', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: true });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('advances prev while disabled; enabling again mid-recording stays closed', () => {
		const decider = new PanelOpenDecider();
		// Recording starts while the toggle is off; every sample still advances prev.
		expect(decider.update('idle', false, true)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', false, true)).toEqual({ open: false, stash: false });
		// If prev had NOT advanced while disabled, this would look like a fresh
		// idle→recording transition and return true.
		expect(decider.update('recording', true, true)).toEqual({ open: false, stash: false });
	});

	it('re-fires open after a "down" blip mid-recording', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('down', true, true)).toEqual({ open: false, stash: false });
		// A blip re-fire re-opens by design; the plugin's reveal path makes that an
		// idempotent re-reveal rather than a focus-stealing activation.
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('re-fires open after an "unauthorized" blip mid-recording', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('unauthorized', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('stash fires on each recording → idle transition across a full cycle', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: true });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: true });
	});

	it('while disabled prev still advances (rec,false → idle,false ⇒ no stash; then rec,true ⇒ open fires)', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', false, true)).toEqual({ open: false, stash: false });
		expect(decider.update('idle', false, true)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('mid-cycle flip rec-with-on → idle-with-off ⇒ stash false', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', false, true)).toEqual({ open: false, stash: false });
	});

	it('router start never opens and router end never stashes', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('router_recording', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('router_recording', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: false });
	});

	it('recording → router_recording → idle never stashes', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('router_recording', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: false });
	});

	it('a direct recording after a router session still opens, exactly once', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('router_recording', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: false, stash: false });
	});

	it('advances prev through router samples while disabled', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', false, true)).toEqual({ open: false, stash: false });
		expect(decider.update('router_recording', false, true)).toEqual({ open: false, stash: false });
		// Enabling mid-router: prev already advanced past idle, so no open…
		expect(decider.update('router_recording', true, true)).toEqual({ open: false, stash: false });
		// …and the router end stashes nothing.
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: false });
	});
});

describe('PanelOpenDecider focus gating', () => {
	it('does not open when the recording edge fires while Obsidian is unfocused', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, false)).toEqual({ open: false, stash: false });
	});

	it('opens (deferred) once when focus arrives mid-recording after an unfocused start', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: false, stash: false });
	});

	it('pending clears when recording ends unfocused; a later focused edge opens immediately', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('stash fires only when Obsidian is focused at recording end', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
		expect(decider.update('idle', true, true)).toEqual({ open: false, stash: true });
	});

	it('a down blip clears the pending open; the re-edge re-arms while still unfocused', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('down', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: true, stash: false });
	});

	it('enabling mid-recording after a disabled start stays closed even when focused', () => {
		const decider = new PanelOpenDecider();
		expect(decider.update('idle', false, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', false, false)).toEqual({ open: false, stash: false });
		expect(decider.update('recording', true, true)).toEqual({ open: false, stash: false });
	});
});

describe('pollDelayMs', () => {
	it('polls fast while Handy is live', () => {
		expect(pollDelayMs('idle')).toBe(POLL_FAST_MS);
		expect(pollDelayMs('recording')).toBe(POLL_FAST_MS);
		expect(pollDelayMs('router_recording')).toBe(POLL_FAST_MS);
	});

	it('backs off when Handy is gone or the state is unknown', () => {
		expect(pollDelayMs('down')).toBe(POLL_SLOW_MS);
		expect(pollDelayMs('unauthorized')).toBe(POLL_SLOW_MS);
		expect(pollDelayMs(undefined)).toBe(POLL_SLOW_MS);
	});
});

describe('autoOpenLabel', () => {
	it('round-trips on and off', () => {
		expect(autoOpenLabel(true)).toBe('Auto-open: on');
		expect(autoOpenLabel(false)).toBe('Auto-open: off');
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
			spineNameMode: 'names',
			spineShowCounts: true,
			displayTheme: 'chips',
			openOnRecording: true,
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

	describe('spineNameMode', () => {
		it('defaults to names', () => {
			expect(mergeSettings({}).spineNameMode).toBe('names');
			expect(DEFAULT_SETTINGS.spineNameMode).toBe('names');
		});

		it('keeps the default when spineNameMode is missing', () => {
			expect(mergeSettings({ sortMode: 'frequency' }).spineNameMode).toBe('names');
		});

		it('preserves a valid initials value', () => {
			expect(mergeSettings({ spineNameMode: 'initials' }).spineNameMode).toBe('initials');
			expect(mergeSettings({ spineNameMode: 'names' }).spineNameMode).toBe('names');
		});

		it('coerces invalid strings to names', () => {
			expect(mergeSettings({ spineNameMode: 'INITIALS' }).spineNameMode).toBe('names');
			expect(mergeSettings({ spineNameMode: 'garbage' }).spineNameMode).toBe('names');
		});

		it('coerces non-string values to names', () => {
			expect(mergeSettings({ spineNameMode: 123 }).spineNameMode).toBe('names');
			expect(mergeSettings({ spineNameMode: true }).spineNameMode).toBe('names');
			expect(mergeSettings({ spineNameMode: null }).spineNameMode).toBe('names');
		});
	});

	describe('spineShowCounts', () => {
		it('defaults to true', () => {
			expect(mergeSettings({}).spineShowCounts).toBe(true);
			expect(DEFAULT_SETTINGS.spineShowCounts).toBe(true);
		});

		it('keeps the default when spineShowCounts is missing', () => {
			expect(mergeSettings({ sortMode: 'frequency' }).spineShowCounts).toBe(true);
		});

		it('preserves a valid false value', () => {
			expect(mergeSettings({ spineShowCounts: false }).spineShowCounts).toBe(false);
			expect(mergeSettings({ spineShowCounts: true }).spineShowCounts).toBe(true);
		});

		it('coerces non-boolean values to true', () => {
			expect(mergeSettings({ spineShowCounts: 123 }).spineShowCounts).toBe(true);
			expect(mergeSettings({ spineShowCounts: 'false' }).spineShowCounts).toBe(true);
			expect(mergeSettings({ spineShowCounts: null }).spineShowCounts).toBe(true);
		});
	});

	describe('badgeMode migration', () => {
		it('maps legacy badgeMode initials to spineNameMode initials with counts shown', () => {
			const result = mergeSettings({ badgeMode: 'initials' });
			expect(result.spineNameMode).toBe('initials');
			expect(result.spineShowCounts).toBe(true);
		});

		it('maps legacy badgeMode count to spineNameMode names', () => {
			expect(mergeSettings({ badgeMode: 'count' }).spineNameMode).toBe('names');
		});

		it('lets an explicit spineNameMode win over a stale legacy badgeMode', () => {
			const result = mergeSettings({ badgeMode: 'initials', spineNameMode: 'names' });
			expect(result.spineNameMode).toBe('names');
		});

		it('ignores garbage legacy badgeMode values', () => {
			const result = mergeSettings({ badgeMode: 'garbage' });
			expect(result.spineNameMode).toBe('names');
			expect(result.spineShowCounts).toBe(true);
		});

		it('drops the legacy badgeMode key from the merged result', () => {
			const result = mergeSettings({ badgeMode: 'initials' });
			expect(result).not.toHaveProperty('badgeMode');
		});
	});

	describe('spine migration defaults', () => {
		it('missing keys keep both spine defaults', () => {
			const result = mergeSettings({ port: 5000 });
			expect(result.spineNameMode).toBe('names');
			expect(result.spineShowCounts).toBe(true);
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

	describe('openOnRecording', () => {
		it('defaults to true', () => {
			expect(mergeSettings({}).openOnRecording).toBe(true);
			expect(DEFAULT_SETTINGS.openOnRecording).toBe(true);
		});

		it('preserves valid boolean values', () => {
			expect(mergeSettings({ openOnRecording: false }).openOnRecording).toBe(false);
			expect(mergeSettings({ openOnRecording: true }).openOnRecording).toBe(true);
		});

		it('coerces non-boolean values to the default', () => {
			expect(mergeSettings({ openOnRecording: 'yes' }).openOnRecording).toBe(true);
			expect(mergeSettings({ openOnRecording: 1 }).openOnRecording).toBe(true);
			expect(mergeSettings({ openOnRecording: null }).openOnRecording).toBe(true);
			expect(mergeSettings({ openOnRecording: undefined }).openOnRecording).toBe(true);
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
