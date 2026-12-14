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