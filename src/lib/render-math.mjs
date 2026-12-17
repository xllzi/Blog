import { parseFragment } from 'parse5';
import { liteAdaptor } from '@mathjax/src/js/adaptors/liteAdaptor.js';
import { HTMLHandler } from '@mathjax/src/js/handlers/html/HTMLHandler.js';
import { TeX } from '@mathjax/src/js/input/tex.js';
import { SVG } from '@mathjax/src/js/output/svg.js';
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js';
import '@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js';
import '@mathjax/src/js/util/asyncLoad/esm.js';

// Read decoded TeX, but splice only the original math ranges. Re-serializing
// the entire fragment would also rewrite Mermaid SVG and embedded media.
function* formulas(node) {
	if (node.tagName === 'math') {
		const semantics = node.childNodes.find(child => child.tagName === 'semantics');
		const source = semantics?.childNodes.find(child => child.tagName === 'annotation' &&
			child.attrs.some(attr => attr.name === 'encoding' && attr.value === 'application/x-tex'));
		const tex = source?.childNodes.map(child => child.value).join('').trim();
		if (tex) {
			const display = node.attrs.some(attr => attr.name === 'display' && attr.value === 'block');
			yield { ...node.sourceCodeLocation, tex, display };
		}
		return;
	}
	for (const child of node.childNodes ?? []) yield* formulas(child);
}

/** @param {string} html */
export async function renderMath(html) {
	if (!html.includes('<math')) return html;
	const fragment = parseFragment(html, { sourceCodeLocationInfo: true });
	const adaptor = liteAdaptor();
	// Keep macros and shared SVG glyph definitions local to this article.
	const output = new SVG({ fontCache: 'global', useXlink: false });
	const document = new HTMLHandler(adaptor).create('', {
		InputJax: new TeX({
			packages: ['base', 'ams', 'newcommand'],
			formatError: (_, error) => { throw new Error(error.message); },
		}),
		OutputJax: output,
	});
	let result = '';
	let offset = 0;
	for (const { startOffset, endOffset, tex, display } of formulas(fragment)) {
		const container = await document.convertPromise(tex, { display }).catch(error => {
			throw new Error(`MathJax: ${error.message}\n${tex}`, { cause: error });
		});
		adaptor.setAttribute(container, 'aria-hidden', 'true');
		result += html.slice(offset, startOffset);
		result += `<span class="math-source">${html.slice(startOffset, endOffset)}</span>`;
		result += adaptor.outerHTML(container);
		offset = endOffset;
	}
	if (!offset) return html;
	return adaptor.outerHTML(output.pageElements(document)) + result + html.slice(offset);
}
