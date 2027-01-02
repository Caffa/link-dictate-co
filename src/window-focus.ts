export interface FocusProbe {
	hasFocus(): boolean;
}

// True when ANY probe reports focus. A probe that throws (dead window) is
// skipped, never crashes the caller.
export function anyWindowFocused(probes: ReadonlyArray<FocusProbe | undefined | null>): boolean {
	for (const probe of probes) {
		if (!probe) continue;
		try {
			if (probe.hasFocus()) return true;
		} catch {
			// ignore: a broken probe must not kill the poll tick
		}
	}
	return false;
}

// Builds the probe list for Obsidian: `activeWindow` (Obsidian's global — the
// actively focused Obsidian window, tracks pop-outs; its document reports
// false once another app takes focus) plus the calling context's own window
// as a fallback for builds without the global. Probes are live: each call
// re-reads hasFocus(). Missing/garbage candidates are skipped, never throw.
export function obsidianFocusProbes(activeWin: unknown, mainWin: unknown): FocusProbe[] {
	const probes: FocusProbe[] = [];
	const readHasFocus = (win: unknown): (() => boolean) | null => {
		const doc = (win as { document?: { hasFocus?: unknown } } | undefined | null)?.document;
		if (doc && typeof doc.hasFocus === 'function') {
			const probeDoc = doc as { hasFocus: () => boolean };
			return () => probeDoc.hasFocus();
		}
		return null;
	};
	const active = readHasFocus(activeWin);
	if (active) probes.push({ hasFocus: active });
	const main = readHasFocus(mainWin);
	if (main) probes.push({ hasFocus: main });
	return probes;
}
