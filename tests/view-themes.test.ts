import { describe, expect, it } from 'bun:test';
import { renderThemeRow, themeListClass, type ThemeRowModel } from '../src/view-themes';

// There is no happy-dom dependency in this repo; DOM shape is exercised in the
// real Obsidian environment. The shim below covers exactly the calls the theme
// renderers make, so the listener/element contract is still testable here.

// --- tiny fake DOM shim (~30 lines) ---
class FakeEl {
	cls: string;
	tag = 'div';
	text = '';
	title?: string;
	children: FakeEl[] = [];
	listeners = new Map<string, number>();
	style = { setProperty: () => {}, cssText: '' };

	constructor(cls: string) {
		this.cls = cls;
	}
	addClass(c: string): void {
		this.cls += ' ' + c;
	}
	setAttr(name: string, value: string): void {
		if (name === 'title') this.title = value;
	}
	createDiv(opts: { cls?: string }): FakeEl {
		return this.make(opts.cls ?? '');
	}
	createSpan(opts: { cls?: string; text?: string; title?: string }): FakeEl {
		return this.make(opts.cls ?? '', 'span', opts.text ?? '', opts.title);
	}
	createEl(tag: string, opts: { cls?: string; text?: string; title?: string }): FakeEl {
		return this.make(opts.cls ?? '', tag, opts.text ?? '', opts.title);
	}
	addEventListener(name: string): void {
		this.listeners.set(name, (this.listeners.get(name) ?? 0) + 1);
	}
	private make(cls: string, tag = 'div', text = '', title?: string): FakeEl {
		const el = new FakeEl(cls);
		el.tag = tag;
		el.text = text;
		el.title = title;
		this.children.push(el);
		return el;
	}
}

function walk(el: FakeEl, visit: (el: FakeEl) => void): void {
	visit(el);
	for (const child of el.children) walk(child, visit);
}

function countListeners(root: FakeEl, name: string): number {
	let total = 0;
	walk(root, (el) => {
		total += el.listeners.get(name) ?? 0;
	});
	return total;
}

// --- fixtures ---
function rowModel(overrides: Partial<ThemeRowModel> = {}): ThemeRowModel {
	return {
		base: 'Some Note',
		folder: null,
		count: 0,
		aliases: [],
		accent: null,
		fromCurrent: false,
		...overrides,
	};
}

function renderChips(aliases: string[]): FakeEl {
	const list = new FakeEl('link-dictate-co-list ldc-theme-chips');
	renderThemeRow(
		list as unknown as HTMLElement,
		'chips',
		rowModel({ aliases, count: aliases.length }),
		{ onMain: () => {}, onAlias: () => {} },
		'count',
	);
	return list;
}

// --- accent text-coloring helpers ---
function renderTheme(
	theme: 'chips' | 'spine' | 'cards',
	overrides: Partial<ThemeRowModel> = {},
	badgeMode: 'count' | 'initials' = 'count',
): FakeEl {
	const list = new FakeEl('link-dictate-co-list ldc-theme-' + theme);
	renderThemeRow(
		list as unknown as HTMLElement,
		theme,
		rowModel(overrides),
		{
			onMain: () => {},
			onAlias: () => {},
		},
		badgeMode,
	);
	return list;
}

function findFirst(root: FakeEl, clsIncludes: string): FakeEl | undefined {
	let found: FakeEl | undefined;
	walk(root, (el) => {
		if (!found && el.cls.includes(clsIncludes)) found = el;
	});
	return found;
}

// Alias insert targets are <button>s; 'ldc-chip' is also a substring of
// container classes like 'ldc-chip-row'/'ldc-chip-hd', so filter by tag.
function findButtons(root: FakeEl, clsIncludes: string): FakeEl[] {
	const found: FakeEl[] = [];
	walk(root, (el) => {
		if (el.tag === 'button' && el.cls.includes(clsIncludes)) found.push(el);
	});
	return found;
}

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

describe('renderThemeRow listener contract', () => {
	it('chips row with 2 aliases binds 3 pointerdown insert targets and zero click listeners', () => {
		const list = renderChips(['alpha', 'beta']);
		expect(countListeners(list, 'pointerdown')).toBe(3); // 1 main + 2 alias buttons
		expect(countListeners(list, 'click')).toBe(0); // click would double-fire on pointerdown
		expect(countListeners(list, 'keydown')).toBe(2); // Enter/Space on alias buttons only

		const buttons: FakeEl[] = [];
		walk(list, (el) => {
			if (el.tag === 'button') buttons.push(el);
		});
		expect(buttons.length).toBe(2);
		for (const btn of buttons) {
			expect(btn.listeners.get('pointerdown')).toBe(1);
			expect(btn.listeners.get('keydown')).toBe(1);
		}
	});

	it('alias-less chips row binds exactly one pointerdown (main only)', () => {
		const list = renderChips([]);
		expect(countListeners(list, 'pointerdown')).toBe(1);
		expect(countListeners(list, 'keydown')).toBe(0);
	});

	it('alias-less chips row creates no chip grid and no alias buttons', () => {
		const list = renderChips([]);
		let grids = 0;
		let buttons = 0;
		walk(list, (el) => {
			if (el.cls.includes('ldc-chip-grid')) grids++;
			if (el.tag === 'button') buttons++;
		});
		expect(grids).toBe(0);
		expect(buttons).toBe(0);
	});
});

describe('renderThemeRow accent text coloring', () => {
	it('chips: accent colors target span and alias chips, count span stays muted', () => {
		const list = renderTheme('chips', { accent: '#ff0000', aliases: ['alpha', 'beta'], count: 2 });
		expect(findFirst(list, 'link-dictate-co-target')?.style.cssText).toContain(
			'color:#ff0000 !important',
		);
		const chips = findButtons(list, 'ldc-chip');
		expect(chips.length).toBe(2);
		for (const chip of chips) {
			expect(chip.style.cssText).toContain('color:#ff0000 !important');
		}
		expect(findFirst(list, 'link-dictate-co-count')?.style.cssText).toBe('');
	});

	it('spine: accent colors name span and pills, not folder/count/main container', () => {
		const list = renderTheme('spine', {
			accent: '#ff0000',
			folder: 'Notes',
			count: 2,
			aliases: ['alpha'],
		});
		expect(findFirst(list, 'ldc-spine-name')?.style.cssText).toContain('color:#ff0000 !important');
		const pills = findButtons(list, 'ldc-spine-pill');
		expect(pills.length).toBe(1);
		for (const pill of pills) {
			expect(pill.style.cssText).toContain('color:#ff0000 !important');
		}
		expect(findFirst(list, 'ldc-spine-folder')?.style.cssText).toBe('');
		expect(findFirst(list, 'ldc-spine-count')?.style.cssText).toBe('');
		expect(findFirst(list, 'link-dictate-co-main')?.style.cssText).toBe('');
	});

	it('cards: accent colors name span and buttons, not folder/count/main container', () => {
		const list = renderTheme('cards', {
			accent: '#ff0000',
			folder: 'Notes',
			count: 2,
			aliases: ['alpha'],
		});
		expect(findFirst(list, 'ldc-card-nm')?.style.cssText).toContain('color:#ff0000 !important');
		const btns = findButtons(list, 'ldc-card-btn');
		expect(btns.length).toBe(1);
		for (const btn of btns) {
			expect(btn.style.cssText).toContain('color:#ff0000 !important');
		}
		expect(findFirst(list, 'ldc-card-fol')?.style.cssText).toBe('');
		expect(findFirst(list, 'ldc-card-count')?.style.cssText).toBe('');
		expect(findFirst(list, 'link-dictate-co-main')?.style.cssText).toBe('');
	});

	it('null accent applies no inline color anywhere (all three themes)', () => {
		for (const theme of ['chips', 'spine', 'cards'] as const) {
			const list = renderTheme(theme, { aliases: ['alpha'], count: 1 });
			expect(findFirst(list, 'link-dictate-co-target')?.style.cssText).toBe('');
			const buttons = findButtons(list, 'ldc-chip');
			expect(buttons.length).toBe(1); // exactly one alias insert target
			for (const btn of buttons) {
				expect(btn.style.cssText).toBe('');
			}
		}
	});
});

// --- badge mode (count vs initials) ---
const THEMES = ['chips', 'spine', 'cards'] as const;

const LEGACY_COUNT_CLASSES: Record<(typeof THEMES)[number], string> = {
	chips: 'link-dictate-co-count',
	spine: 'link-dictate-co-count ldc-spine-count',
	cards: 'link-dictate-co-count ldc-card-count',
};

describe('renderThemeRow badge mode: count (legacy)', () => {
	for (const theme of THEMES) {
		it(`${theme}: shows the count number with legacy classes and no title`, () => {
			const list = renderTheme(theme, { base: 'Aline Ossett', count: 3 }, 'count');
			const span = findFirst(list, 'link-dictate-co-count');
			expect(span).toBeDefined();
			expect(span?.text).toBe('3');
			expect(span?.cls).toBe(LEGACY_COUNT_CLASSES[theme]);
			expect(span?.title).toBeUndefined();
		});

		it(`${theme}: omits the badge when count is 0`, () => {
			const list = renderTheme(theme, { base: 'Aline Ossett', count: 0 }, 'count');
			expect(findFirst(list, 'link-dictate-co-count')).toBeUndefined();
		});
	}

	it('keeps count > 0 gating independent of the base name (empty base still shows the number)', () => {
		const list = renderTheme('chips', { base: '', folder: null, count: 2 }, 'count');
		const span = findFirst(list, 'link-dictate-co-count');
		expect(span?.text).toBe('2');
		expect(span?.cls).toBe('link-dictate-co-count');
	});
});

describe('renderThemeRow badge mode: initials (spine-only)', () => {
	for (const theme of THEMES) {
		if (theme === 'spine') {
			it('spine: swaps the name span to the monogram and keeps the count badge', () => {
				const list = renderTheme('spine', { base: 'Aline Ossett', count: 3 }, 'initials');
				const nameSpan = findFirst(list, 'ldc-spine-name');
				expect(nameSpan?.text).toBe('AO');
				expect(nameSpan?.title).toBe('Aline Ossett');
				const badge = findFirst(list, 'link-dictate-co-count');
				expect(badge).toBeDefined();
				expect(badge?.text).toBe('3');
				expect(badge?.cls).toBe(LEGACY_COUNT_CLASSES.spine);
				expect(badge?.title).toBeUndefined();
			});

			it('spine: count-0 row shows the monogram only, no badge', () => {
				const list = renderTheme('spine', { base: 'Aline Ossett', count: 0 }, 'initials');
				const nameSpan = findFirst(list, 'ldc-spine-name');
				expect(nameSpan?.text).toBe('AO');
				expect(nameSpan?.title).toBe('Aline Ossett');
				expect(findFirst(list, 'link-dictate-co-count')).toBeUndefined();
			});
		} else {
			it(`${theme}: initials mode is ignored — legacy count badge, no ldc-initials`, () => {
				const list = renderTheme(theme, { base: 'Aline Ossett', count: 3 }, 'initials');
				const span = findFirst(list, 'link-dictate-co-count');
				expect(span).toBeDefined();
				expect(span?.text).toBe('3');
				expect(span?.cls).toBe(LEGACY_COUNT_CLASSES[theme]);
				expect(span?.title).toBeUndefined();
			});

			it(`${theme}: initials mode omits the badge when count is 0`, () => {
				const list = renderTheme(theme, { base: 'Aline Ossett', count: 0 }, 'initials');
				expect(findFirst(list, 'link-dictate-co-count')).toBeUndefined();
			});
		}
	}

	it('chips × initials still shows the numeric count', () => {
		const list = renderTheme('chips', { base: 'Aline Ossett', count: 7 }, 'initials');
		const span = findFirst(list, 'link-dictate-co-count');
		expect(span?.text).toBe('7');
	});

	it('spine initials: monogram comes from base, not aliases, and the badge stays numeric', () => {
		const list = renderTheme(
			'spine',
			{ base: 'Aline Ossett', aliases: ['Ally', 'Zed'], count: 1 },
			'initials',
		);
		const nameSpan = findFirst(list, 'ldc-spine-name');
		expect(nameSpan?.text).toBe('AO');
		expect(nameSpan?.title).toBe('Aline Ossett');
		expect(findFirst(list, 'link-dictate-co-count')?.text).toBe('1');
	});

	it('spine initials: empty base keeps the empty name span (no folder fallback), folder stays', () => {
		const list = renderTheme('spine', { base: '', folder: 'Notes', count: 0 }, 'initials');
		expect(findFirst(list, 'link-dictate-co-count')).toBeUndefined();
		const nameSpan = findFirst(list, 'ldc-spine-name');
		expect(nameSpan?.text).toBe('');
		expect(nameSpan?.title).toBeUndefined();
		expect(findFirst(list, 'ldc-spine-folder')?.text).toBe('Notes');
	});

	it('cards × initials shows the count badge even when base is empty', () => {
		const list = renderTheme('cards', { base: '', folder: 'Notes', count: 2 }, 'initials');
		const span = findFirst(list, 'link-dictate-co-count');
		expect(span?.text).toBe('2');
		expect(span?.title).toBeUndefined();
	});

	it('chips initials: empty-name row still shows the count', () => {
		const list = renderTheme('chips', { base: '', folder: null, count: 4 }, 'initials');
		const span = findFirst(list, 'link-dictate-co-count');
		expect(span?.text).toBe('4');
		expect(span?.title).toBeUndefined();
	});

	it('spine initials: folder-collision row takes the monogram from base', () => {
		const list = renderTheme(
			'spine',
			{ base: 'Aline Ossett', folder: 'Notes', count: 1 },
			'initials',
		);
		const nameSpan = findFirst(list, 'ldc-spine-name');
		expect(nameSpan?.text).toBe('AO');
		expect(nameSpan?.title).toBe('Aline Ossett');
		expect(findFirst(list, 'ldc-spine-folder')?.text).toBe('Notes');
		expect(findFirst(list, 'link-dictate-co-count')?.text).toBe('1');
	});
});

describe('renderThemeRow insert contract across badge modes', () => {
	for (const theme of THEMES) {
		for (const badgeMode of ['count', 'initials'] as const) {
			it(`${theme} × ${badgeMode}: main row still binds exactly one pointerdown insert`, () => {
				const list = renderTheme(theme, { base: 'Aline Ossett', count: 0 }, badgeMode);
				expect(countListeners(list, 'pointerdown')).toBe(1);
				expect(countListeners(list, 'click')).toBe(0);
			});
		}
	}
});
