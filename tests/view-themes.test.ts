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
	children: FakeEl[] = [];
	listeners = new Map<string, number>();
	style = { setProperty: () => {}, cssText: '' };

	constructor(cls: string) {
		this.cls = cls;
	}
	addClass(c: string): void {
		this.cls += ' ' + c;
	}
	createDiv(opts: { cls?: string }): FakeEl {
		return this.make(opts.cls ?? '');
	}
	createSpan(opts: { cls?: string; text?: string }): FakeEl {
		return this.make(opts.cls ?? '', 'span', opts.text ?? '');
	}
	createEl(tag: string, opts: { cls?: string; text?: string }): FakeEl {
		return this.make(opts.cls ?? '', tag, opts.text ?? '');
	}
	addEventListener(name: string): void {
		this.listeners.set(name, (this.listeners.get(name) ?? 0) + 1);
	}
	private make(cls: string, tag = 'div', text = ''): FakeEl {
		const el = new FakeEl(cls);
		el.tag = tag;
		el.text = text;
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
	);
	return list;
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
