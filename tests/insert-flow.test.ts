import { describe, expect, it } from 'bun:test';
import { insertPlanForState } from '../src/insert-flow';

describe('insertPlanForState', () => {
	it('recording sends through Handy', () => {
		expect(insertPlanForState('recording')).toBe('send_recording');
	});

	it('router_recording sends through Handy like recording', () => {
		expect(insertPlanForState('router_recording')).toBe('send_recording');
	});

	it('idle pastes locally without contacting Handy', () => {
		expect(insertPlanForState('idle')).toBe('local_insert');
	});

	it('down pastes locally and flags the unreachable notice', () => {
		expect(insertPlanForState('down')).toBe('local_insert_down');
	});

	it('unauthorized only shows a notice', () => {
		expect(insertPlanForState('unauthorized')).toBe('notice_unauthorized');
	});
});
