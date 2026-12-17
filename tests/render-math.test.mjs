import assert from 'node:assert/strict';
import test from 'node:test';
import { renderMath } from '../src/lib/render-math.mjs';

const math = tex => `<math><semantics><mi>x</mi><annotation encoding="application/x-tex">${tex}</annotation></semantics></math>`;

test('renders annotated formulas with one self-contained glyph cache per article', async () => {
	const diagram = '<svg id="mermaid-figure-1"><text>A &amp; B</text></svg>';
	const html = math('x &lt; y') + diagram + math('x');
	const rendered = await renderMath(html);
	assert.ok(rendered.includes(diagram));
	assert.ok(rendered.includes(math('x &lt; y')));
	assert.equal(rendered.match(/aria-hidden="true"/g)?.length, 2);
	assert.equal(rendered.match(/id="MJX-SVG-global-cache"/g)?.length, 1);
	const ids = [...rendered.matchAll(/<path id="([^"]+)"/g)].map(match => match[1]);
	const uses = [...rendered.matchAll(/<use [^>]*href="#([^"]+)"/g)].map(match => match[1]);
	assert.equal(uses.length, 4);
	assert.equal(ids.length, 3);
	for (const id of uses) assert.ok(ids.includes(id));
	assert.equal(await renderMath(html), rendered);
});

test('leaves unannotated MathML and escaped code untouched', async () => {
	const html = '<math><mi>x</mi></math><code>&lt;math&gt;</code>';
	assert.equal(await renderMath(html), html);
});

test('reports the source of invalid TeX instead of publishing a broken formula', async () => {
	await assert.rejects(renderMath(math('x + \\unknownCommand')), /MathJax:.*\nx \+ \\unknownCommand/);
});
