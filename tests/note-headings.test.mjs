import assert from 'node:assert/strict';
import test from 'node:test';
import { noteHeadings } from '../src/lib/note-headings.mjs';

test('indents under real parents, including headings inside folded notebook sections', () => {
	const html = `
		<h3 id="引言">引言</h3>
		<h2 id="方法">方法</h2>
		<details><summary><h4 id="步骤"><strong>步骤</strong> &amp; <code>code</code></h4></summary>
		<h5 id="例子">例子</h5></details>
		<h3 id="步骤-1">步骤</h3>`;
	assert.deepEqual(noteHeadings(html), [
		{ id: '引言', text: '引言', depth: 0 },
		{ id: '方法', text: '方法', depth: 0 },
		{ id: '步骤', text: '步骤 & code', depth: 1 },
		{ id: '例子', text: '例子', depth: 2 },
		{ id: '步骤-1', text: '步骤', depth: 1 },
	]);
});

test('keeps a single math label and ignores untargetable headings and diagram content', () => {
	const html = `
		<h2>无锚点</h2><h2 id="empty"> </h2>
		<svg><foreignObject><h2 id="diagram">图表</h2></foreignObject></svg>
		<h2 id="x">求解 <math><semantics><mi>x</mi><annotation>x</annotation></semantics></math></h2>`;
	assert.deepEqual(noteHeadings(html), [{ id: 'x', text: '求解 x', depth: 0 }]);
});
