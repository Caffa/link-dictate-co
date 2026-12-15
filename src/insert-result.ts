import type { InsertResult } from './handy-client';

export type InsertNoticeKind = 'unauthorized' | 'buffer_full' | 'error' | 'no_editor';

export interface InsertResultFlow {
	sent: (token: string) => void;
	insertLocal: (token: string) => boolean;
	notice: (kind: InsertNoticeKind) => void;
}

export function applyInsertResult(result: InsertResult, token: string, flow: InsertResultFlow): void {
	switch (result) {
		case 'ok':
			flow.sent(token);
			break;
		case 'not_recording':
			if (!flow.insertLocal(token)) {
				flow.notice('no_editor');
			}
			break;
		case 'unauthorized':
		case 'buffer_full':
		case 'error':
			flow.notice(result);
			break;
		default:
			flow.notice('error');
	}
}
