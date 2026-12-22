import type { HandyState } from './handy-client';

export type DisplayTheme = 'chips' | 'spine' | 'cards';

export type SortMode = 'position' | 'frequency' | 'frequency-combined';

export const SORT_MODES: readonly SortMode[] = ['position', 'frequency', 'frequency-combined'];

export type BadgeMode = 'count' | 'initials';

export const BADGE_MODES: readonly BadgeMode[] = ['count', 'initials'];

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
	badgeMode: BadgeMode;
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
	badgeMode: 'count',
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

export function nextBadgeMode(mode: BadgeMode): BadgeMode {
	const idx = BADGE_MODES.indexOf(mode);
	if (idx === -1) {
		return 'count';
	}
	return BADGE_MODES[(idx + 1) % BADGE_MODES.length] as BadgeMode;
}

export function badgeModeLabel(mode: BadgeMode): string {
	switch (mode) {
		case 'initials':
			return 'Badges: initials';
		default:
			return 'Badges: counts';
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
export class PanelOpenDecider {
	private prev?: HandyState;

	update(state: HandyState, enabled: boolean): { open: boolean; stash: boolean } {
		const open = shouldOpenPanel(this.prev, state, enabled);
		const stash = shouldStashPanel(this.prev, state, enabled);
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

	if ('badgeMode' in raw) {
		const mode = raw.badgeMode as BadgeMode;
		out.badgeMode = BADGE_MODES.includes(mode) ? mode : 'count';
	}

	return out;
}
