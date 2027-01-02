import { describe, expect, it } from 'bun:test';
import { anyWindowFocused, obsidianFocusProbes, type FocusProbe } from '../src/window-focus';

const probeOf = (focused: boolean): FocusProbe => ({
	hasFocus: () => focused,
});

const throwingProbe = (): FocusProbe => ({
	hasFocus: () => {
		throw new Error('dead window');
	},
});

describe('anyWindowFocused', () => {
	it('returns true when a single probe reports focus', () => {
		expect(anyWindowFocused([probeOf(true)])).toBe(true);
	});

	it('returns false when every probe reports no focus', () => {
		expect(anyWindowFocused([probeOf(false), probeOf(false)])).toBe(false);
	});

	it('skips undefined and null probes', () => {
		expect(anyWindowFocused([undefined, null, probeOf(true)])).toBe(true);
		expect(anyWindowFocused([undefined, null])).toBe(false);
	});

	it('returns true when a focused probe follows an unfocused one', () => {
		expect(anyWindowFocused([probeOf(false), probeOf(true)])).toBe(true);
	});

	it('skips a throwing probe without aborting later probes', () => {
		expect(anyWindowFocused([throwingProbe(), probeOf(true)])).toBe(true);
		expect(anyWindowFocused([throwingProbe(), probeOf(false)])).toBe(false);
		expect(anyWindowFocused([probeOf(false), throwingProbe()])).toBe(false);
	});

	it('returns false for an empty list', () => {
		expect(anyWindowFocused([])).toBe(false);
	});
});

describe('obsidianFocusProbes', () => {
	it('builds live probes that re-read hasFocus on every call', () => {
		const activeDoc = { hasFocus: () => true };
		const mainDoc = { hasFocus: () => false };
		const probes = obsidianFocusProbes(
			{ document: activeDoc },
			{ document: mainDoc },
		);
		expect(probes).toHaveLength(2);
		expect(anyWindowFocused(probes)).toBe(true);
		// The probe reads at call time, not construction time: a focus change
		// between polls is picked up by the same probe list.
		activeDoc.hasFocus = () => false;
		mainDoc.hasFocus = () => true;
		expect(anyWindowFocused(probes)).toBe(true);
	});

	it('falls back to the main window when activeWindow is missing', () => {
		const mainDoc = { hasFocus: () => true };
		const probes = obsidianFocusProbes(undefined, { document: mainDoc });
		expect(probes).toHaveLength(1);
		expect(anyWindowFocused(probes)).toBe(true);
	});

	it('skips a candidate whose document lacks hasFocus', () => {
		const mainDoc = { hasFocus: () => false };
		const probes = obsidianFocusProbes(
			{ document: {} },
			{ document: mainDoc },
		);
		expect(probes).toHaveLength(1);
		expect(anyWindowFocused(probes)).toBe(false);
	});

	it('returns an empty list when both candidates are garbage', () => {
		expect(obsidianFocusProbes(undefined, undefined)).toEqual([]);
		expect(obsidianFocusProbes(null, {})).toEqual([]);
	});
});
