import assert from 'node:assert/strict';
import test from 'node:test';
import { createTimeline } from '../src/scripts/fold-model.js';

const noon = Date.UTC(2026, 11, 16, 12);

test('a fresh visit and a returning reader see the same state after a long absence', () => {
	const visit = createTimeline();
	const first = visit(noon);
	const later = noon + 24 * 60 * 60 * 1000;
	const next = visit(later);
	assert.notDeepEqual(first.height, next.height);
	assert.notDeepEqual(first.change, next.change);
	assert.deepEqual(next, createTimeline()(later));
	assert.deepEqual(visit(noon), first);
});

test('shape and color drift slowly even at a training interval boundary', () => {
	const visit = createTimeline();
	const before = visit(noon - 1000);
	const now = visit(noon);
	const after = visit(noon + 1000);
	for (const key of ['height', 'change']) {
		now[key].forEach((value, i) => {
			const incoming = value - before[key][i];
			const outgoing = after[key][i] - value;
			assert.ok(Math.abs(incoming) < 0.003);
			assert.ok(Math.abs(outgoing - incoming) < 0.00001);
		});
		assert.notDeepEqual(now[key], visit(noon + 30000)[key]);
	}
});
