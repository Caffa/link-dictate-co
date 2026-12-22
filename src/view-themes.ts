// Per-theme row renderers for the link panel (chips / spine / cards layouts).
// Pure DOM builders: no Handy imports, no plugin state.
import { styleForColor } from './linkcolor-api';
import { initialsOf } from './display';
import type { DisplayTheme, SpineNameMode } from './settings-core';

export interface ThemeRowModel {
	base: string;
	folder: string | null;
	count: number;
	aliases: string[];
	accent: string | null;
	fromCurrent: boolean;
}

export function themeListClass(theme: DisplayTheme): string {
	return 'ldc-theme-' + theme;
}

export function renderThemeRow(
	list: HTMLElement,
	theme: DisplayTheme,
	row: ThemeRowModel,
	handlers: { onMain: () => void; onAlias: (alias: string) => void },
	spineNameMode: SpineNameMode,
	showCounts: boolean,
): void {
	switch (theme) {
		case 'chips':
			renderChipsRow(list, row, handlers);
			break;
		case 'spine':
			renderSpineRow(list, row, handlers, spineNameMode, showCounts);
			break;
		case 'cards':
			renderCardsRow(list, row, handlers);
			break;
		// Unknown future theme values fall back to the default chips layout.
		default:
			renderChipsRow(list, row, handlers);
			break;
	}
}

function applyRowState(rowEl: HTMLElement, row: ThemeRowModel): void {
	if (row.fromCurrent) {
		rowEl.addClass('link-dictate-co-from-current');
	}
	if (row.accent) {
		rowEl.style.setProperty('--ldc-accent', row.accent);
	}
}

// Text elements (target span + alias buttons) take the accent inline too, as
// the pre-theme renderer did at 723e9d6^ — styles.css only derives decorative
// bars/tints from --ldc-accent. Null accent → no inline text style.
function applyTextColor(el: HTMLElement, accent: string | null): void {
	if (accent) el.style.cssText = styleForColor(accent);
}

// Insert must fire on pointerdown (not click): legacy commit a97a241 —
// panel rebuilds can swallow the click before it completes.
function bindInsert(el: HTMLElement, action: () => void): void {
	el.addEventListener('pointerdown', (ev) => {
		if (ev.button !== 0) return;
		action();
	});
}

// Alias <button>s are focusable, so Enter/Space must activate them too.
// No click handler: it would double-fire alongside the pointerdown binding.
function bindAliasInsert(el: HTMLElement, action: () => void): void {
	bindInsert(el, action);
	el.addEventListener('keydown', (ev) => {
		if (ev.key === 'Enter' || ev.key === ' ') {
			ev.preventDefault();
			if (ev.repeat) return;
			action();
		}
	});
}

// B · tiny header + chip grid (counts only — name and count toggles are spine-only)
function renderChipsRow(
	list: HTMLElement,
	row: ThemeRowModel,
	handlers: { onMain: () => void; onAlias: (alias: string) => void },
): void {
	const rowEl = list.createDiv({ cls: 'link-dictate-co-row ldc-chip-row' });
	applyRowState(rowEl, row);

	const main = rowEl.createDiv({ cls: 'link-dictate-co-main ldc-chip-hd' });
	const targetSpan = main.createSpan({ cls: 'link-dictate-co-target', text: row.base });
	applyTextColor(targetSpan, row.accent);
	if (row.folder) {
		main.createSpan({ cls: 'link-dictate-co-folder', text: row.folder });
	}
	if (row.count > 0) {
		main.createSpan({ cls: 'link-dictate-co-count', text: String(row.count) });
	}
	bindInsert(main, handlers.onMain);

	// No grid (and no phantom gap) when the row has no aliases.
	if (row.aliases.length > 0) {
		const grid = rowEl.createDiv({ cls: 'ldc-chip-grid' });
		for (const alias of row.aliases) {
			const chip = grid.createEl('button', { cls: 'ldc-chip', text: alias });
			applyTextColor(chip, row.accent);
			bindAliasInsert(chip, () => handlers.onAlias(alias));
		}
	}
}

// A · vertical spine + alias pills
function renderSpineRow(
	list: HTMLElement,
	row: ThemeRowModel,
	handlers: { onMain: () => void; onAlias: (alias: string) => void },
	spineNameMode: SpineNameMode,
	showCounts: boolean,
): void {
	const rowEl = list.createDiv({ cls: 'link-dictate-co-row ldc-spine-row' });
	applyRowState(rowEl, row);

	const main = rowEl.createDiv({ cls: 'link-dictate-co-main ldc-spine' });
	const mono = spineNameMode === 'initials' ? initialsOf(row.base) : '';
	const useInitials = mono !== '';
	const targetSpan = main.createSpan({
		cls: 'link-dictate-co-target ldc-spine-name',
		text: useInitials ? mono : row.base,
	});
	if (useInitials) {
		targetSpan.setAttr('title', row.base);
	}
	applyTextColor(targetSpan, row.accent);
	if (row.folder) {
		main.createSpan({ cls: 'ldc-spine-folder', text: row.folder });
	}
	if (row.count > 0 && showCounts) {
		main.createSpan({ cls: 'link-dictate-co-count ldc-spine-count', text: String(row.count) });
	}
	bindInsert(main, handlers.onMain);

	const col = rowEl.createDiv({ cls: 'ldc-spine-col' });
	for (const alias of row.aliases) {
		const pill = col.createEl('button', { cls: 'ldc-chip ldc-spine-pill', text: alias });
		applyTextColor(pill, row.accent);
		bindAliasInsert(pill, () => handlers.onAlias(alias));
	}
}

// C · card + full-width alias buttons (counts only — name and count toggles are spine-only)
function renderCardsRow(
	list: HTMLElement,
	row: ThemeRowModel,
	handlers: { onMain: () => void; onAlias: (alias: string) => void },
): void {
	const rowEl = list.createDiv({ cls: 'link-dictate-co-row ldc-card' });
	applyRowState(rowEl, row);

	const main = rowEl.createDiv({ cls: 'link-dictate-co-main ldc-card-hd' });
	const targetSpan = main.createSpan({
		cls: 'link-dictate-co-target ldc-card-nm',
		text: row.base,
	});
	applyTextColor(targetSpan, row.accent);
	if (row.folder) {
		main.createSpan({ cls: 'ldc-card-fol', text: row.folder });
	}
	if (row.count > 0) {
		main.createSpan({
			cls: 'link-dictate-co-count ldc-card-count',
			text: String(row.count),
		});
	}
	bindInsert(main, handlers.onMain);

	for (const alias of row.aliases) {
		const btn = rowEl.createEl('button', { cls: 'ldc-chip ldc-card-btn', text: alias });
		applyTextColor(btn, row.accent);
		bindAliasInsert(btn, () => handlers.onAlias(alias));
	}
}
