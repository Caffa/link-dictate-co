import { describe, expect, it } from 'bun:test';
import { themeListClass } from '../src/view-themes';

// DOM output tests are deliberately skipped: no happy-dom dependency in this
// repo, and the renderers are exercised in the real Obsidian environment.
describe('themeListClass', () => {
	it('maps chips to the chips list scope class', () => {
		expect(themeListClass('chips')).toBe('ldc-theme-chips');
	});

	it('maps spine to the spine list scope class', () => {
		expect(themeListClass('spine')).toBe('ldc-theme-spine');
	});

	it('maps cards to the cards list scope class', () => {
		expect(themeListClass('cards')).toBe('ldc-theme-cards');
	});
});
