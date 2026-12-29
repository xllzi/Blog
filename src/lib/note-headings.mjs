import { parseFragment } from 'parse5';

function label(node) {
	if (node.nodeName === '#text') return node.value;
	if (node.tagName === 'annotation') return '';
	if (node.tagName === 'img') return node.attrs.find(attr => attr.name === 'alt')?.value ?? '';
	if (node.tagName === 'br') return ' ';
	return node.childNodes?.map(label).join('') ?? '';
}

/** Read the original heading anchors before MathJax adds its SVG output.
 * @param {string} html
 */
export function noteHeadings(html) {
	/** @type {{id: string, text: string, depth: number}[]} */
	const headings = [];
	const parents = [];

	function visit(node) {
		if (/^h[2-6]$/.test(node.tagName)) {
			const id = node.attrs.find(attr => attr.name === 'id')?.value;
			const text = label(node).replace(/\s+/g, ' ').trim();
			if (!id || !text) return;

			// A note can start at h3 or skip levels. Indent only under a real parent.
			const level = Number(node.tagName[1]);
			while (parents.at(-1) >= level) parents.pop();
			headings.push({ id, text, depth: parents.length });
			parents.push(level);
			return;
		}
		if (['svg', 'math', 'pre', 'code'].includes(node.tagName)) return;
		for (const child of node.childNodes ?? []) visit(child);
	}

	visit(parseFragment(html));
	return headings;
}
