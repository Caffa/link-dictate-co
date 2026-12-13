// Contract source: /Users/caffae/Notes/TestPlugin/.obsidian/plugins/links-coloring/README.md
// See section "Public API for other plugins" in the Link Colorer 2.1.0 README.
// This module is pure: no Obsidian imports, no host mutation.

import { basenameOfTarget } from './display';

export interface LinkColorDisplayOptions {
	/** Page whose recorded display colors should be consulted; null skips the page registry. */
	sourcePath?: string | null;
	/** When true, a total miss returns null instead of a deterministic prediction. */
	cachedOnly?: boolean;
}

export interface LinkColorerApi {
	version: 1;
	isReady(): boolean;
	getColorForLink(text: string): string | null;
	getColorsForLinks(texts: string[]): Record<string, string | null>;
	onRecolor?(cb: () => void | Promise<void>): () => void;
	getDisplayColorForLink?(text: string, options?: LinkColorDisplayOptions): string | null;
	getPageColors?(sourcePath?: string | null): ReadonlyMap<string, string>;
	getColorRevision?(): number;
}

let lastAbsentLog = 0;
const ABSENT_LOG_THROTTLE_MS = 30_000;

export function throttledDebugMissingApi(): void {
	const now = Date.now();
	if (now - lastAbsentLog > ABSENT_LOG_THROTTLE_MS) {
		lastAbsentLog = now;
		console.debug('link-colorer API not available; skipping color integration');
	}
}

let lastInvalidLog = 0;
const INVALID_LOG_THROTTLE_MS = 30_000;

export function throttledDebugInvalidApi(): void {
	const now = Date.now();
	if (now - lastInvalidLog > INVALID_LOG_THROTTLE_MS) {
		lastInvalidLog = now;
		console.debug('link-colorer API candidate rejected; version or shape mismatch');
	}
}

export function asLinkColorerApi(candidate: unknown): LinkColorerApi | null {
	if (!candidate || typeof candidate !== 'object') return null;
	const api = candidate as Record<string, unknown>;
	if (api.version !== 1) return null;
	if (typeof api.isReady !== 'function') return null;
	if (typeof api.getColorForLink !== 'function') return null;
	if (typeof api.getColorsForLinks !== 'function') return null;
	if (api.onRecolor !== undefined && typeof api.onRecolor !== 'function') return null;
	if (
		api.getDisplayColorForLink !== undefined &&
		typeof api.getDisplayColorForLink !== 'function'
	) {
		return null;
	}
	return api as unknown as LinkColorerApi;
}

export function pickApi(
	pluginsRecord: Record<string, unknown> | undefined,
	win: { linkColorerApi?: unknown } | undefined,
): LinkColorerApi | null {
	let candidate: unknown;

	try {
		const pluginInstance = pluginsRecord?.['link-colorer'] as
			| { getApi?: () => unknown }
			| undefined;
		candidate = pluginInstance?.getApi?.();
	} catch {
		// fall through to window fallback
	}

	if (candidate === undefined || candidate === null) {
		candidate = win?.linkColorerApi;
	}

	return asLinkColorerApi(candidate);
}

export function safeGetColor(api: LinkColorerApi | null, text: string): string | null {
	if (!api || typeof text !== 'string' || text.trim().length === 0) return null;
	try {
		const color = api.getColorForLink(text);
		if (typeof color !== 'string' || !color.startsWith('#')) return null;
		return color;
	} catch {
		return null;
	}
}

// Same safe pattern as safeGetColor, for the optional display-color method.
function safeProbeDisplayColor(
	api: LinkColorerApi,
	text: string,
	options: LinkColorDisplayOptions,
): string | null {
	if (typeof text !== 'string' || text.trim().length === 0) return null;
	try {
		const color = api.getDisplayColorForLink?.(text, options);
		if (typeof color !== 'string' || !color.startsWith('#')) return null;
		return color;
	} catch {
		return null;
	}
}

// Returns the exact color the provider paints for this link on the given page
// (per-page collision repair included): cachedOnly probes hit the active-page
// color or pinned cache without predicting; a total miss falls through to one
// deterministic prediction on the primary text. Providers without the
// display-color method fall back to the base-color API on the primary text.
export function safeGetDisplayColor(
	api: LinkColorerApi | null,
	target: string,
	sourcePath?: string | null,
	preferFullPath = false,
): string | null {
	if (!api) return null;
	const fullText = prepareLinkText(target);
	const baseText = basenameOfTarget(fullText);
	const primary = preferFullPath ? fullText : baseText;
	const secondary = preferFullPath ? baseText : fullText;
	if (typeof api.getDisplayColorForLink !== 'function') {
		return safeGetColor(api, primary);
	}
	const probes = primary === secondary ? [primary] : [primary, secondary];
	for (const text of probes) {
		const color = safeProbeDisplayColor(api, text, { sourcePath, cachedOnly: true });
		if (color) return color;
	}
	return safeProbeDisplayColor(api, primary, { sourcePath, cachedOnly: false });
}

export function styleForColor(color: string): string {
	return `color:${color} !important;-webkit-text-fill-color:${color} !important;--link-color:${color} !important;--link-external-color:${color} !important;`;
}

export function prepareLinkText(target: string): string {
	const withoutMd = target.length > 3 && target.endsWith('.md') ? target.slice(0, -3) : target;
	try {
		return decodeURIComponent(withoutMd);
	} catch {
		return withoutMd;
	}
}
