import { parentDirOf } from './display';

export type PathStatus = 'missing' | 'md' | 'other';

export interface DataReadyProbe {
	cacheOf(path: string): unknown;
	statusOf(path: string): PathStatus;
}

export function collectSameFolderSourcePaths(
	resolved: Record<string, Record<string, number>>,
	currentPath: string,
): string[] {
	if (!currentPath) return [];
	return Object.keys(resolved).filter(
		(p) => p !== currentPath && parentDirOf(p) === parentDirOf(currentPath),
	);
}

export function collectRefreshReadPaths(input: {
	currentPath: string;
	aliasMode: 'all' | 'used';
	sameFolderPaths: string[];
	rowTargets: string[];
}): string[] {
	const set = new Set<string>();
	if (input.currentPath) set.add(input.currentPath);
	if (input.aliasMode === 'used') {
		for (const p of input.sameFolderPaths) set.add(p);
	}
	for (const p of input.rowTargets) set.add(p);
	return Array.from(set);
}

export function isDataReady(paths: string[], probe: DataReadyProbe): boolean {
	for (const path of paths) {
		if (probe.statusOf(path) === 'md' && probe.cacheOf(path) == null) {
			return false;
		}
	}
	return true;
}

export type DataGateDecision = 'ready' | 'defer' | 'expired';

export interface DataGateClock {
	now(): number;
	// Returns a cancel function; decide() must supersede its previous schedule.
	schedule(fn: () => void, delayMs: number): () => void;
}

export function createDataGate(
	clock: DataGateClock,
	opts: { maxWaitMs: number; retryDelayMs: number },
): {
	/** isReady is the caller's probe verdict; onRetry fires after retryDelayMs on 'defer'. */
	decide(isReady: boolean, readPaths: string[], onRetry: () => void): DataGateDecision;
	cancel(): void;
} {
	let pendingCancel: (() => void) | null = null;
	let pendingToken: symbol | null = null;
	let deadline: number | null = null;
	let signature: string | null = null;

	function cancelPending() {
		pendingToken = null;
		if (pendingCancel) {
			pendingCancel();
			pendingCancel = null;
		}
	}

	return {
		decide(isReady, readPaths, onRetry) {
			// Supersede any previous schedule.
			cancelPending();
			if (isReady) {
				deadline = null;
				signature = null;
				return 'ready';
			}
			const sig = readPaths.slice().sort().join('\n');
			if (sig !== signature) {
				signature = sig;
				deadline = clock.now() + opts.maxWaitMs;
			}
			const now = clock.now();
			if (deadline !== null && now >= deadline) {
				return 'expired';
			}
			const token = Symbol();
			pendingToken = token;
			pendingCancel = clock.schedule(() => {
				if (pendingToken !== token) return;
				pendingToken = null;
				onRetry();
			}, opts.retryDelayMs);
			return 'defer';
		},
		cancel() {
			cancelPending();
		},
	};
}
