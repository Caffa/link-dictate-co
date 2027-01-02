import type { HandyState } from './handy-client';

export type DisplayTheme = 'chips' | 'spine' | 'cards';

export type SortMode = 'position' | 'frequency' | 'frequency-combined';

export const SORT_MODES: readonly SortMode[] = ['position', 'frequency', 'frequency-combined'];

export type SpineNameMode = 'names' | 'initials';

export const SPINE_NAME_MODES: readonly SpineNameMode[] = ['names', 'initials'];

export const DISPLAY_THEMES: readonly DisplayTheme[] = ['chips', 'spine', 'cards'];

export interface LinkDictateCoSettings {
	port: number;
	secret: string;
	insertStyle: 'wikilink' | 'alias';
	showCurrentNote: boolean;
	showSameFolder: boolean;
	showVaultWide: boolean;
	linkFilters: string;
	aliasMode: 'all' | 'used';
	sortMode: SortMode;
	spineNameMode: SpineNameMode;
	spineShowCounts: boolean;
	displayTheme: DisplayTheme;
	openOnRecording: boolean;
}

export const DEFAULT_SETTINGS: LinkDictateCoSettings = {
	port: 48213,
	secret: '',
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
};

export function nextSortMode(mode: SortMode): SortMode {
	const idx = SORT_MODES.indexOf(mode);
	if (idx === -1) {
		return 'position';
	}
	return SORT_MODES[(idx + 1) % SORT_MODES.length] as SortMode;
}

export function sortModeLabel(mode: SortMode): string {
	switch (mode) {
		case 'frequency':
			return 'Frequency order';
		case 'frequency-combined':
			return 'Combined order';
		default:
			return 'Position order';
	}
}

export function nextSpineNameMode(mode: SpineNameMode): SpineNameMode {
	const idx = SPINE_NAME_MODES.indexOf(mode);
	if (idx === -1) {
		return 'names';
	}
	return SPINE_NAME_MODES[(idx + 1) % SPINE_NAME_MODES.length] as SpineNameMode;
}

export function spineNameModeLabel(mode: SpineNameMode): string {
	switch (mode) {
		case 'initials':
			return 'Names: initials';
		default:
			return 'Names: names';
	}
}

export function nextDisplayTheme(theme: DisplayTheme): DisplayTheme {
	const idx = DISPLAY_THEMES.indexOf(theme);
	if (idx === -1) {
		return 'chips';
	}
	return DISPLAY_THEMES[(idx + 1) % DISPLAY_THEMES.length] as DisplayTheme;
}

export function displayThemeButtonLabel(mode: DisplayTheme): string {
	switch (mode) {
		case 'spine':
			return 'Theme: spine';
		case 'cards':
			return 'Theme: cards';
		default:
			return 'Theme: chips';
	}
}

export function spineCountsLabel(showCounts: boolean): 'Counts: shown' | 'Counts: hidden' {
	return showCounts ? 'Counts: shown' : 'Counts: hidden';
}

export const POLL_FAST_MS = 250;
export const POLL_SLOW_MS = 2000;

// Fast while Handy is live so the idle→recording edge is caught almost
// instantly; back off when Handy is gone to stop useless polling churn.
export function pollDelayMs(state: HandyState | undefined): number {
	return state === 'idle' || state === 'recording' || state === 'router_recording'
		? POLL_FAST_MS
		: POLL_SLOW_MS;
}

export function shouldOpenPanel(
	prevState: HandyState | undefined,
	state: HandyState,
	enabled: boolean,
): boolean {
	return enabled && prevState !== 'recording' && state === 'recording';
}

export function shouldStashPanel(
	prevState: HandyState | undefined,
	state: HandyState,
	enabled: boolean,
): boolean {
	return enabled && prevState === 'recording' && state === 'idle';
}

export function autoOpenLabel(enabled: boolean): 'Auto-open: on' | 'Auto-open: off' {
	return enabled ? 'Auto-open: on' : 'Auto-open: off';
}

// Advances prev on EVERY sample (enabled or not), so view lifecycle churn —
// fresh panel instances polling mid-recording — can never restart the
// idle→recording transition and re-open the panel.
//
// `focused` is "an Obsidian window is the focused app". The panel only
// surfaces when the user is actually in Obsidian: an edge that fires while
// another app is frontmost arms `pendingOpen` instead of revealing, and the
// reveal happens on the first focused sample while the same recording
// continues. Stash is gated (never deferred): a recording that ends
// elsewhere leaves the dock exactly as it was.
export class PanelOpenDecider {
	private prev?: HandyState;
	private pendingOpen = false;

	update(state: HandyState, enabled: boolean, focused: boolean): { open: boolean; stash: boolean } {
		const wantsOpen = shouldOpenPanel(this.prev, state, enabled);
		const stash = shouldStashPanel(this.prev, state, enabled) && focused;
		let open = false;
		if (state !== 'recording') {
			this.pendingOpen = false;
		} else if (wantsOpen && focused) {
			open = true;
			this.pendingOpen = false;
		} else if (wantsOpen && !focused) {
			this.pendingOpen = true;
		} else if (focused && this.pendingOpen) {
			open = true;
			this.pendingOpen = false;
		}
		this.prev = state;
		return { open, stash };
	}
}

export function mergeSettings(input: unknown): LinkDictateCoSettings {
	const out = { ...DEFAULT_SETTINGS };
	if (typeof input !== 'object' || input === null) {
		return out;
	}

	const raw = input as Record<string, unknown>;

	if ('port' in raw) {
		const parsed = parseInt(String(raw.port), 10);
		if (!Number.isNaN(parsed) && parsed > 0) {
			out.port = parsed;
		}
	}

	if ('secret' in raw && typeof raw.secret === 'string') {
		out.secret = raw.secret;
	}

	if ('insertStyle' in raw) {
		const style = String(raw.insertStyle);
		if (style === 'wikilink' || style === 'alias') {
			out.insertStyle = style;
		}
	}

	for (const key of [
		'showCurrentNote',
		'showSameFolder',
		'showVaultWide',
		'openOnRecording',
	] as const) {
		if (key in raw && typeof raw[key] === 'boolean') {
			out[key] = raw[key];
		}
	}

	if ('linkFilters' in raw && typeof raw.linkFilters === 'string') {
		out.linkFilters = raw.linkFilters;
	} else {
		out.linkFilters = '';
	}

	if ('aliasMode' in raw) {
		const mode = String(raw.aliasMode);
		out.aliasMode = mode === 'all' || mode === 'used' ? mode : 'used';
	}

	if ('sortMode' in raw) {
		const mode = raw.sortMode as SortMode;
		out.sortMode = SORT_MODES.includes(mode) ? mode : 'position';
	}

	if ('displayTheme' in raw) {
		const theme = String(raw.displayTheme);
		out.displayTheme =
			theme === 'chips' || theme === 'spine' || theme === 'cards' ? theme : 'chips';
	}

	if ('spineNameMode' in raw) {
		const mode = raw.spineNameMode as SpineNameMode;
		out.spineNameMode = SPINE_NAME_MODES.includes(mode) ? mode : 'names';
	}

	if ('spineShowCounts' in raw && typeof raw.spineShowCounts === 'boolean') {
		out.spineShowCounts = raw.spineShowCounts;
	}

	// One-time migration: legacy badgeMode 'initials' users keep monograms;
	// spineShowCounts stays true (counts-off is click-time, not data).
	if ('badgeMode' in raw && raw.badgeMode === 'initials' && !('spineNameMode' in raw)) {
		out.spineNameMode = 'initials';
	}

	return out;
}
