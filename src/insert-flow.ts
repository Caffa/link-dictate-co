import type { HandyState } from './handy-client';

export type InsertPlan = 'send_recording' | 'local_insert' | 'local_insert_down' | 'notice_unauthorized';

// Recording needs the refocus-then-POST path so Handy's injected keystrokes
// land in the tracked editor — direct and router recordings alike, so
// mid-recording inserts during router sessions are never pasted locally.
// Idle and down never contact Handy: paste locally without touching focus.
// Unauthorized has no insert path; notice only.
export function insertPlanForState(state: HandyState): InsertPlan {
	if (state === 'recording' || state === 'router_recording') return 'send_recording';
	if (state === 'unauthorized') return 'notice_unauthorized';
	if (state === 'down') return 'local_insert_down';
	return 'local_insert';
}
