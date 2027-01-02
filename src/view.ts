import {
	ItemView,
	Notice,
	parseFrontMatterAliases,
	WorkspaceLeaf,
} from 'obsidian';
import type LinkDictateCoPlugin from './plugin';
import { HandyClient } from './handy-client';
import type { HandyState } from './handy-client';
import { requestUrlTransport } from './transport';
import {
	currentNoteCounts,
	currentNoteLinks,
	frequentLinks,
	lastOffsetsByTarget,
	rankByPosition,
	sameFolderLinks,
	type FrequentLink,
	type LinkOccurrence,
} from './links';
import { formatInsertToken } from './token';
import { applyInsertResult } from './insert-result';
import { insertPlanForState } from './insert-flow';
import {
	basenameOfTarget,
	extractUsedAliases,
	filterAliases,
	groupCollisions,
	insertTargetFor,
	mergeCurrentAndFolderRows,
	parentDirOf,
	parseLinkFilters,
	targetMatchesFilters,
	trimFilterFromBasename,
	type MergedRow,
} from './display';
import {
	pickApi,
	safeGetDisplayColor,
	throttledDebugInvalidApi,
	throttledDebugMissingApi,
	type LinkColorerApi,
} from './linkcolor-api';
import { VIEW_TYPE_LINK_DICTATE_CO } from './refresh-guard';
import {
	collectRefreshReadPaths,
	collectSameFolderSourcePaths,
	createDataGate,
	isDataReady,
} from './data-ready';
import type { DataGateClock } from './data-ready';
import {
	autoOpenLabel,
	displayThemeButtonLabel,
	nextDisplayTheme,
	nextSortMode,
	nextSpineNameMode,
	pollDelayMs,
	sortModeLabel,
	spineCountsLabel,
	spineNameModeLabel,
} from './settings-core';
import { renderThemeRow, themeListClass } from './view-themes';

const VAULT_LINK_LIMIT = 25;
const DATA_RETRY_INTERVAL_MS = 500;
const DATA_READY_MAX_WAIT_MS = 10000;
// Handy is sent the insert only after Obsidian's deferred window-focus
// re-activation (~100ms after a cross-window click) has fired, so the
// refocus that precedes the POST is the final focus change.
const INSERT_REFOCUS_SETTLE_MS = 300;

export class LinkDictateCoView extends ItemView {
	plugin: LinkDictateCoPlugin;
	rootEl: HTMLElement;
	statusEl: HTMLElement;
	sentLinksEl: HTMLElement;
	sortToggleEl: HTMLButtonElement;
	badgeToggleEl: HTMLButtonElement;
	countsToggleEl: HTMLButtonElement;
	private themeToggleEl!: HTMLElement;
	autoOpenToggleEl: HTMLButtonElement;
	currentSectionEl: HTMLElement;
	sameFolderSectionEl: HTMLElement;
	vaultSectionEl: HTMLElement;
	emptyHintEl: HTMLElement;
	pollTimer?: number;
	private closed = false;
	private currentHasLinks = false;
	private sameFolderHasLinks = false;
	private vaultHasLinks = false;
	private dataGate!: ReturnType<typeof createDataGate>;

	constructor(leaf: WorkspaceLeaf, plugin: LinkDictateCoPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.rootEl = this.contentEl.createDiv({ cls: 'link-dictate-co-container' });
		const headerEl = this.rootEl.createDiv({ cls: 'link-dictate-co-header' });
		this.statusEl = headerEl.createDiv({ cls: 'link-dictate-co-status ldc-idle' });
		this.sentLinksEl = headerEl.createDiv({ cls: 'link-dictate-co-sent-links' });
		this.autoOpenToggleEl = headerEl.createEl('button', { cls: 'link-dictate-co-auto-open-toggle' });
		this.autoOpenToggleEl.addEventListener('click', () => {
			void this.handleToggleAutoOpen();
		});
		this.sortToggleEl = headerEl.createEl('button', { cls: 'link-dictate-co-sort-toggle' });
		this.sortToggleEl.addEventListener('click', () => {
			void this.handleToggleSortMode();
		});
		this.renderSortButton();
		this.renderAutoOpenButton();
		this.currentSectionEl = this.rootEl.createDiv({ cls: 'link-dictate-co-section' });
		this.sameFolderSectionEl = this.rootEl.createDiv({ cls: 'link-dictate-co-section' });
		this.vaultSectionEl = this.rootEl.createDiv({ cls: 'link-dictate-co-section' });
		this.emptyHintEl = this.rootEl.createDiv({
			cls: 'link-dictate-co-empty link-dictate-co-global-hint',
			text: 'No links yet',
		});
		this.themeToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-theme-toggle' });
		this.themeToggleEl.addEventListener('click', () => {
			void this.handleToggleTheme();
		});
		this.renderThemeButton();
		this.badgeToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-badge-toggle' });
		this.badgeToggleEl.addEventListener('click', () => {
			void this.handleToggleNameMode();
		});
		this.renderNamesButton();
		this.countsToggleEl = this.rootEl.createEl('button', { cls: 'link-dictate-co-counts-toggle' });
		this.countsToggleEl.addEventListener('click', () => {
			void this.handleToggleCounts();
		});
		this.renderCountsButton();
		const clock: DataGateClock = {
			now: () => Date.now(),
			schedule: (fn, delayMs) => {
				const id = window.setTimeout(fn, delayMs);
				return () => window.clearTimeout(id);
			},
		};
		this.dataGate = createDataGate(clock, {
			maxWaitMs: DATA_READY_MAX_WAIT_MS,
			retryDelayMs: DATA_RETRY_INTERVAL_MS,
		});
	}

	getViewType(): string {
		return VIEW_TYPE_LINK_DICTATE_CO;
	}

	getDisplayText(): string {
		return 'Link Dictate Co';
	}

	getIcon(): string {
		return 'link';
	}

	async onOpen(): Promise<void> {
		this.refresh();
		this.renderSentLinks();
		void this.pollState();
	}

	async onClose(): Promise<void> {
		this.closed = true;
		if (this.pollTimer) {
			window.clearTimeout(this.pollTimer);
			this.pollTimer = undefined;
		}
		this.dataGate.cancel();
	}

	private handyClient(): HandyClient {
		return new HandyClient(
			this.plugin.settings.port,
			this.plugin.settings.secret,
			requestUrlTransport,
		);
	}

	async pollState(): Promise<void> {
		let state: HandyState | undefined;
		try {
			state = await this.handyClient().state();

			// Settings are read live each poll so the toggle applies instantly. The
			// plugin owns the transition memory, so a poll from a fresh view
			// instance mid-recording can't re-trigger the panel open.
			await this.plugin.noteHandyState(state);

			this.statusEl.removeClasses(['ldc-idle', 'ldc-recording']);

			if (state !== 'recording' && state !== 'router_recording' && this.plugin.sentLinks.list().length > 0) {
				this.plugin.sentLinks.clear();
				this.renderSentLinks();
			}

			switch (state) {
				case 'recording':
					this.statusEl.addClass('ldc-recording');
					this.statusEl.setText('Recording');
					break;
				case 'router_recording':
					this.statusEl.addClass('ldc-recording');
					this.statusEl.setText('Router recording');
					break;
				case 'unauthorized':
					this.statusEl.addClass('ldc-idle');
					this.statusEl.setText('Unauthorized — check secret');
					break;
				case 'down':
					this.statusEl.addClass('ldc-idle');
					this.statusEl.setText('Handy unreachable');
					break;
				default:
					this.statusEl.addClass('ldc-idle');
					this.statusEl.setText('Idle');
			}

			this.renderSentLinks();
		} finally {
			this.scheduleNextPoll(state);
		}
	}

	// Adaptive self-scheduling: fast while Handy is live, slow while down — the
	// poll delay is chosen from the last sample, so the idle→recording edge is
	// caught within milliseconds of the user starting a dictation. Guarded so
	// nothing survives onClose and two schedules can never stack.
	private scheduleNextPoll(state: HandyState | undefined): void {
		if (this.closed || this.pollTimer !== undefined) return;
		this.pollTimer = window.setTimeout(() => {
			this.pollTimer = undefined;
			void this.pollState();
		}, pollDelayMs(state));
	}

	private renderSentLinks(): void {
		this.sentLinksEl.empty();
		const links = this.plugin.sentLinks.list();
		for (const link of links) {
			this.sentLinksEl.createSpan({
				cls: 'sent-link-dot',
				title: link.token,
			});
		}
	}

	private renderSortButton(): void {
		const { sortMode } = this.plugin.settings;
		this.sortToggleEl.setText(sortModeLabel(sortMode));
		const tooltip = `Click to switch to ${sortModeLabel(nextSortMode(sortMode))}`;
		this.sortToggleEl.setAttr('title', tooltip);
		this.sortToggleEl.setAttr('aria-label', tooltip);
		this.sortToggleEl.removeClasses(['ldc-sort-position', 'ldc-sort-frequency', 'ldc-sort-frequency-combined']);
		this.sortToggleEl.addClass(`ldc-sort-${sortMode}`);
	}

	private async handleToggleSortMode(): Promise<void> {
		this.plugin.settings.sortMode = nextSortMode(this.plugin.settings.sortMode);
		await this.plugin.saveData(this.plugin.settings);
		this.renderSortButton();
		this.refresh();
	}

	private renderNamesButton(): void {
		const { spineNameMode, displayTheme } = this.plugin.settings;
		this.badgeToggleEl.style.display = displayTheme === 'spine' ? '' : 'none';
		this.badgeToggleEl.setText(spineNameModeLabel(spineNameMode));
		const tooltip = `Click to switch to ${spineNameModeLabel(nextSpineNameMode(spineNameMode))}`;
		this.badgeToggleEl.setAttr('title', tooltip);
		this.badgeToggleEl.setAttr('aria-label', tooltip);
		this.badgeToggleEl.removeClasses(['ldc-namemode-names', 'ldc-namemode-initials']);
		this.badgeToggleEl.addClass(`ldc-namemode-${spineNameMode}`);
	}

	private async handleToggleNameMode(): Promise<void> {
		this.plugin.settings.spineNameMode = nextSpineNameMode(this.plugin.settings.spineNameMode);
		if (
			this.plugin.settings.spineNameMode === 'initials' &&
			this.plugin.settings.spineShowCounts
		) {
			this.plugin.settings.spineShowCounts = false;
		}
		await this.plugin.saveData(this.plugin.settings);
		this.refresh();
	}

	private renderCountsButton(): void {
		const { spineShowCounts, displayTheme } = this.plugin.settings;
		this.countsToggleEl.style.display = displayTheme === 'spine' ? '' : 'none';
		this.countsToggleEl.setText(spineCountsLabel(spineShowCounts));
		const tooltip = `Click to switch to ${spineCountsLabel(!spineShowCounts)}`;
		this.countsToggleEl.setAttr('title', tooltip);
		this.countsToggleEl.setAttr('aria-label', tooltip);
		this.countsToggleEl.removeClasses(['ldc-counts-on', 'ldc-counts-off']);
		this.countsToggleEl.addClass(spineShowCounts ? 'ldc-counts-on' : 'ldc-counts-off');
	}

	private async handleToggleCounts(): Promise<void> {
		this.plugin.settings.spineShowCounts = !this.plugin.settings.spineShowCounts;
		await this.plugin.saveData(this.plugin.settings);
		this.refresh();
	}

	private renderThemeButton(): void {
		const { displayTheme } = this.plugin.settings;
		this.themeToggleEl.setText(displayThemeButtonLabel(displayTheme));
		const tooltip = `Click to switch to ${displayThemeButtonLabel(nextDisplayTheme(displayTheme))}`;
		this.themeToggleEl.setAttr('title', tooltip);
		this.themeToggleEl.setAttr('aria-label', tooltip);
		this.themeToggleEl.removeClasses(['ldc-theme-chips', 'ldc-theme-spine', 'ldc-theme-cards']);
		this.themeToggleEl.addClass(`ldc-theme-${displayTheme}`);
	}

	private async handleToggleTheme(): Promise<void> {
		this.plugin.settings.displayTheme = nextDisplayTheme(this.plugin.settings.displayTheme);
		await this.plugin.saveData(this.plugin.settings);
		this.renderThemeButton();
		this.refresh();
	}

	private renderAutoOpenButton(): void {
		const enabled = this.plugin.settings.openOnRecording;
		this.autoOpenToggleEl.setText(autoOpenLabel(enabled));
		const tooltip = enabled ? 'Click to turn auto-open off' : 'Click to turn auto-open on';
		this.autoOpenToggleEl.setAttr('title', tooltip);
		this.autoOpenToggleEl.setAttr('aria-label', tooltip);
		if (enabled) {
			this.autoOpenToggleEl.addClass('ldc-auto-open-on');
		} else {
			this.autoOpenToggleEl.removeClasses(['ldc-auto-open-on']);
		}
	}

	private async handleToggleAutoOpen(): Promise<void> {
		this.plugin.settings.openOnRecording = !this.plugin.settings.openOnRecording;
		await this.plugin.saveData(this.plugin.settings);
		this.renderAutoOpenButton();
	}

	refresh(currentOnly = false): void {
		this.renderNamesButton();
		this.renderCountsButton();
		this.renderThemeButton();
		const resolved = this.app.metadataCache.resolvedLinks as Record<
			string,
			Record<string, number>
		>;
		// Follow the last markdown editor the user actually focused; fall back
		// to the workspace active file only when nothing valid is tracked, so
		// clicking this pane in another pop-out window cannot repaint the
		// wrong links.
		const trackedPath = this.plugin.editorFocus.currentTrackedFilePath(this.app.workspace);
		const activeFile = trackedPath === null ? this.app.workspace.getActiveFile() : null;

		const currentPath = trackedPath ?? activeFile?.path ?? '';
		// null (not '') when unknown: the provider treats null as "skip the page
		// registry" and undefined as "resolve the active file itself".
		const sourcePath = currentPath || null;
		const { settings } = this.plugin;
		const api = this.resolveLinkColorerApi();
		const colorCache = new Map<string, string>();
		const filters = parseLinkFilters(settings.linkFilters);
		const sameFolderPaths = collectSameFolderSourcePaths(resolved, currentPath);
		const usedAliases = this.gatherUsedAliases([currentPath, ...sameFolderPaths].filter(Boolean));
		const positions =
			settings.sortMode === 'position' && currentPath
				? this.currentNoteLastPositions(currentPath)
				: undefined;

		const sameFolderUnfiltered =
			settings.showSameFolder && currentPath
				? sameFolderLinks(resolved, currentPath, VAULT_LINK_LIMIT)
				: [];
		const sameFolderFiltered = sameFolderUnfiltered.filter((link) =>
			targetMatchesFilters(link.target, filters),
		);

		const isMerged = settings.showCurrentNote && settings.showSameFolder;
		const currentCounts = isMerged
			? new Map(
					[...currentNoteCounts(resolved, currentPath)].filter(([target]) =>
						targetMatchesFilters(target, filters),
					),
				)
			: new Map<string, number>();
		const merged = isMerged
			? mergeCurrentAndFolderRows(currentCounts, sameFolderFiltered, settings.sortMode, positions)
			: [];

		const currentRows = (positions
			? rankByPosition(currentNoteLinks(resolved, currentPath), positions)
			: currentNoteLinks(resolved, currentPath)
		)
			.filter((target) => targetMatchesFilters(target, filters))
			.map((target) => ({ target, count: 0, fromCurrent: true as const }));

		const frequent =
			!currentOnly && settings.showVaultWide
				? frequentLinks(resolved, VAULT_LINK_LIMIT)
				: [];
		const vaultRows =
			!currentOnly
				? (settings.showVaultWide
					? frequent
							.filter((link) => targetMatchesFilters(link.target, filters))
							.map((link) => ({ ...link, fromCurrent: false as const }))
					: [])
				: [];

		const rowTargets: string[] = [];
		if (isMerged) {
			rowTargets.push(...merged.map((r) => r.target));
		} else {
			if (settings.showCurrentNote) {
				rowTargets.push(...currentRows.map((r) => r.target));
			}
			if (settings.showSameFolder) {
				rowTargets.push(...sameFolderFiltered.map((link) => link.target));
			}
		}
		if (!currentOnly && settings.showVaultWide) {
			rowTargets.push(...vaultRows.map((r) => r.target));
		}

		const readPaths = collectRefreshReadPaths({
			currentPath,
			aliasMode: settings.aliasMode,
			sameFolderPaths,
			rowTargets,
		});
		const probe = {
			cacheOf: (p: string) => this.app.metadataCache.getCache(p),
			statusOf: (p: string): 'missing' | 'md' | 'other' => {
				const f = this.app.vault.getAbstractFileByPath(p);
				if (!f) return 'missing';
				return (f as { extension?: string }).extension === 'md' ? 'md' : 'other';
			},
		};
		const decision = this.dataGate.decide(isDataReady(readPaths, probe), readPaths, () => this.refresh(currentOnly));
		if (decision === 'defer') {
			return;
		}

		if (isMerged) {
			this.sameFolderSectionEl.empty();
			this.sameFolderSectionEl.style.display = 'none';
			this.currentHasLinks = this.renderSection(
				this.currentSectionEl,
				true,
				'Current note & folder',
				merged,
				api,
				colorCache,
				filters,
				usedAliases,
				sourcePath,
			);
			this.sameFolderHasLinks = false;
		} else {
			this.currentHasLinks = this.renderSection(
				this.currentSectionEl,
				settings.showCurrentNote,
				'Current note',
				currentRows,
				api,
				colorCache,
				filters,
				usedAliases,
				sourcePath,
			);

			this.sameFolderHasLinks = this.renderSection(
				this.sameFolderSectionEl,
				settings.showSameFolder,
				'Same folder',
				sameFolderFiltered.map((link) => ({ ...link, fromCurrent: false })),
				api,
				colorCache,
				filters,
				usedAliases,
				sourcePath,
			);
		}

		if (!currentOnly) {
			this.vaultHasLinks = this.renderSection(
				this.vaultSectionEl,
				settings.showVaultWide,
				'Vault-wide frequent links',
				vaultRows,
				api,
				colorCache,
				filters,
				usedAliases,
				sourcePath,
			);
		}

		this.updateEmptyHint();
	}

	private currentNoteLastPositions(currentPath: string): Map<string, number> {
		const cache = this.app.metadataCache.getCache(currentPath);
		if (!cache) {
			return new Map();
		}
		const occurrences: LinkOccurrence[] = [
			...(cache.links ?? []),
			...(cache.embeds ?? []),
		].map((entry) => ({ link: entry.link, offset: entry.position.start.offset }));
		return lastOffsetsByTarget(occurrences, (linkpath) => {
			return this.app.metadataCache.getFirstLinkpathDest(linkpath, currentPath)?.path ?? null;
		});
	}

	private gatherUsedAliases(paths: string[]): Set<string> {
		const originals: string[] = [];
		for (const path of paths) {
			const cache = this.app.metadataCache.getCache(path);
			if (!cache?.links) continue;
			for (const link of cache.links) {
				if (link.original) {
					originals.push(link.original);
				}
			}
		}
		return extractUsedAliases(originals);
	}

	private updateEmptyHint(): void {
		const { settings } = this.plugin;
		const enabledSections =
			((settings.showCurrentNote || settings.showSameFolder) ? 1 : 0) +
			(settings.showVaultWide ? 1 : 0);
		const hasLinks =
			((settings.showCurrentNote || settings.showSameFolder) && this.currentHasLinks) ||
			(settings.showSameFolder && this.sameFolderHasLinks) ||
			(settings.showVaultWide && this.vaultHasLinks);
		this.emptyHintEl.style.display = enabledSections > 0 && !hasLinks ? '' : 'none';
	}

	private renderSection(
		section: HTMLElement,
		enabled: boolean,
		title: string,
		rows: MergedRow[],
		api: LinkColorerApi | null,
		colorCache: Map<string, string>,
		filters: string[],
		usedAliases: Set<string>,
		sourcePath: string | null,
	): boolean {
		section.empty();
		if (!enabled) {
			section.style.display = 'none';
			return false;
		}
		section.style.display = '';
		section.createDiv({
			cls: 'link-dictate-co-section-title',
			text: title,
		});

		const list = section.createDiv({ cls: 'link-dictate-co-list' });
		list.addClass(themeListClass(this.plugin.settings.displayTheme));

		if (rows.length === 0) {
			list.createDiv({
				cls: 'link-dictate-co-empty',
				text: 'No links available',
			});
			return false;
		}

		const targets = rows.map((row) => row.target);
		const collisions = groupCollisions(targets);

		for (const row of rows) {
			const { target, count, fromCurrent } = row;
			const aliases = this.getAliases(target, usedAliases);
			const firstAlias = aliases[0] ?? null;
			const base = basenameOfTarget(target);
			const displayBase = filters.length > 0 ? trimFilterFromBasename(base, filters) : base;
			const folder = collisions.has(base) ? parentDirOf(target) : null;
			// Rows whose basename collides with another folder's row are probed by
			// full path so the provider resolves the exact target; the rest match
			// what the editor paints (the basename the link was written with).
			const color = this.getCachedColor(target, api, colorCache, sourcePath, collisions.has(base));

			renderThemeRow(
				list,
				this.plugin.settings.displayTheme,
				{
					base: displayBase,
					folder,
					count,
					aliases,
					accent: color,
					fromCurrent,
				},
				{
					onMain: () => void this.handleInsert(target, firstAlias),
					onAlias: (alias) => void this.handleInsert(target, alias, true),
				},
				this.plugin.settings.spineNameMode,
				this.plugin.settings.spineShowCounts,
			);
		}

		return true;
	}

	private getAliases(target: string, usedAliases: Set<string>): string[] {
		const cache = this.app.metadataCache.getCache(target);
		const raw = cache?.frontmatter ? parseFrontMatterAliases(cache.frontmatter) : null;
		const used = this.plugin.settings.aliasMode === 'used' ? usedAliases : undefined;
		return filterAliases(raw, target, used);
	}

	private resolveLinkColorerApi(): LinkColorerApi | null {
		const pluginsRecord = (this.app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins
			?.plugins;
		const win = window as unknown as { linkColorerApi?: unknown };
		const api = pickApi(pluginsRecord, win);
		if (!api) {
			if (this.hasLinkColorerCandidate(pluginsRecord, win)) {
				throttledDebugInvalidApi();
			} else {
				throttledDebugMissingApi();
			}
			return null;
		}
		if (!api.isReady()) {
			return null;
		}
		return api;
	}

	private hasLinkColorerCandidate(
		pluginsRecord: Record<string, unknown> | undefined,
		win: { linkColorerApi?: unknown } | undefined,
	): boolean {
		try {
			const pluginInstance = pluginsRecord?.['link-colorer'] as
				| { getApi?: () => unknown }
				| undefined;
			const pluginApi = pluginInstance?.getApi?.();
			if (pluginApi !== null && pluginApi !== undefined) return true;
		} catch {
			// ignore
		}
		return win?.linkColorerApi !== null && win?.linkColorerApi !== undefined;
	}

	private getCachedColor(
		target: string,
		api: LinkColorerApi | null,
		colorCache: Map<string, string>,
		sourcePath: string | null,
		preferFullPath: boolean,
	): string | null {
		if (!api) return null;
		const cached = colorCache.get(target);
		if (cached !== undefined) return cached;
		const color = safeGetDisplayColor(api, target, sourcePath, preferFullPath);
		if (color) {
			colorCache.set(target, color);
		}
		return color;
	}

	private async handleInsert(target: string, alias: string | null = null, forceAlias = false): Promise<void> {
		const collisions = groupCollisions(this.app.vault.getFiles().map((f) => f.path));
		const token = formatInsertToken(
			insertTargetFor(target, collisions),
			alias,
			this.plugin.settings.insertStyle,
			forceAlias,
		);
		const plan = insertPlanForState(await this.handyClient().state());
		if (plan === 'notice_unauthorized') {
			this.plugin.showHandyNotice('unauthorized');
			return;
		}
		if (plan === 'send_recording') {
			await new Promise((resolve) => window.setTimeout(resolve, INSERT_REFOCUS_SETTLE_MS));
			// Refocus before inserting so Handy's injected keystrokes land in the editor,
			// not this panel. The boolean is safe to ignore: proceed with the insert even
			// if no editor was ever tracked.
			this.plugin.editorFocus.refocus();
			const result = await this.handyClient().insert(token);
			applyInsertResult(result, token, {
				sent: (t) => {
					this.plugin.sentLinks.add(t);
					this.renderSentLinks();
				},
				insertLocal: (t) => this.plugin.editorFocus.insertAtCursor(t),
				notice: (kind) => {
					if (kind === 'no_editor') {
						new Notice('Open a note to insert links');
						return;
					}
					this.plugin.showHandyNotice(kind);
				},
			});
			return;
		}
		// Idle or down: paste at the cursor without focusing. replaceSelection
		// writes without raising the tracked editor's window, so focus stays here
		// and more links can be clicked; the paste already landed in the note.
		const pasted = this.plugin.editorFocus.insertAtCursor(token);
		if (!pasted) {
			new Notice('Open a note to insert links');
			return;
		}
		if (plan === 'local_insert_down') {
			new Notice('Handy unreachable — pasted into note');
		}
	}
}
