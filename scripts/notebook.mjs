import { readFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { slug } from 'github-slugger';
import { convert } from 'pandoc-wasm';
import { parseFragment, serializeOuter } from 'parse5';
import { parse } from 'yaml';
import { renderDiagrams } from './diagrams.mjs';

function frontMatter(source) {
	const header = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source);
	if (!header) return;
	return { meta: parse(header[1]), body: source.slice(header[0].length) };
}

function collapsedHeading(cell) {
	return cell.metadata?.['jp-MarkdownHeadingCollapsed'] === true || cell.metadata?.heading_collapsed === true;
}

export function readNotebook(file) {
	const notebook = JSON.parse(readFileSync(file, 'utf8'));
	if (notebook?.nbformat !== 4 || !Array.isArray(notebook.cells) || !notebook.cells.length) {
		throw new Error('需要包含单元格的 Jupyter Notebook（nbformat 4）。');
	}
	const { cells } = notebook;
	for (const [index, cell] of cells.entries()) {
		// Pandoc uses cell IDs to distinguish same-named pasted images in older notebooks.
		cell.id ??= `cell-${index}`;
		if (Array.isArray(cell.source)) cell.source = cell.source.join('');
		if (typeof cell.source !== 'string') throw new Error('Notebook 单元格缺少有效的 source。');
	}
	const first = cells[0];
	const header = ['raw', 'markdown'].includes(first.cell_type) && frontMatter(first.source);
	if (header) {
		if (header.body.trim()) first.source = header.body;
		else cells.shift();
	}
	const { title, date, category } = notebook.metadata ?? {};
	const meta = { title, date, category, ...header?.meta };
	const intro = cells.find(cell => cell.cell_type === 'markdown');
	if (intro && meta.title == null) {
		const heading = /^\s*#[ \t]+([^\r\n]+)(?:\r?\n|$)/.exec(intro.source);
		if (heading) {
			meta.title = heading[1].trim();
			intro.source = intro.source.slice(heading[0].length);
			if (collapsedHeading(intro)) intro.source = '# 查看正文\n\n' + intro.source;
		}
	}
	meta.title ??= basename(file, '.ipynb');
	return { meta, render: () => renderNotebook(notebook, dirname(file)) };
}

function notebookLink(href) {
	const path = href.split(/[?#]/, 1)[0];
	if (!path.endsWith('.ipynb') || /^(?:\/|[a-z][\w+.-]*:)/i.test(path)) return href;
	try {
		const id = slug(decodeURIComponent(basename(path, '.ipynb')));
		return id && !id.startsWith('_') ? `/posts/${id}/${href.slice(path.length)}` : href;
	} catch {
		return href;
	}
}

const mediaTypes = {
	'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
	'.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif',
	'.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};

function embed(src, directory) {
	if (src.startsWith('data:')) return src;
	const path = decodeURIComponent(src.split(/[?#]/, 1)[0]);
	const type = mediaTypes[extname(path).toLowerCase()];
	if (!type || /^(?:\/|[a-z][\w+.-]*:)/i.test(path)) {
		throw new Error(`请使用可嵌入的本地相对路径：${src}`);
	}
	const data = readFileSync(resolve(directory, path)).toString('base64');
	return `data:${type};base64,${data}`;
}

function attr(node, name) {
	return node.attrs.find(a => a.name === name);
}

function* elements(node) {
	for (const child of node.childNodes ?? []) {
		if (!child.tagName) continue;
		yield child;
		yield* elements(child);
	}
}

function codeCell(blocks, { jupyter, collapsed } = {}) {
	const [source, ...outputs] = blocks;
	if (source?.tagName !== 'pre') throw new Error('无法识别代码单元格。');
	const open = jupyter?.source_hidden ? '' : ' open';
	const code = `<details${open}><summary>查看代码</summary>${serializeOuter(source)}</details>`;
	const output = outputs.map(block => serializeOuter(block)).join('\n');
	return output && (jupyter?.outputs_hidden ?? collapsed)
		? code + '<details><summary>查看输出</summary>' + output + '</details>'
		: code + output;
}

async function renderNotebook(notebook, directory) {
	// Pandoc embeds attachments and saved outputs. Relative files live outside WASM.
	const { stdout, stderr, warnings } = await convert({
		from: 'ipynb+tex_math_single_backslash-blank_before_header-blank_before_blockquote+lists_without_preceding_blankline',
		to: 'html5', wrap: 'none', 'math-method': 'mathml', 'syntax-highlighting': 'none',
		'embed-resources': true, 'shift-heading-level-by': 1,
	}, JSON.stringify(notebook), {});
	const warning = warnings.find(w => w.verbosity === 'WARNING' && w.type !== 'CouldNotFetchResource');
	if (stderr || warning) throw new Error(stderr || warning.pretty);
	const cells = parseFragment(stdout).childNodes.filter(node => node.tagName);
	if (cells.length !== notebook.cells.length) throw new Error('Pandoc 返回的单元格数量不符。');

	await prepareContent(cells, directory);
	return assembleSections(cells, notebook.cells);
}

const isHeading = node => /^h[1-6]$/.test(node.tagName);

async function prepareContent(cells, directory) {
	const anchors = new Set();
	const diagrams = [];
	for (const cell of cells) {
		const markdown = attr(cell, 'class')?.value.split(/\s+/).includes('markdown');
		for (const node of elements(cell)) {
			if (node.tagName === 'script') throw new Error('笔记含脚本，请改用静态输出。');
			const src = attr(node, 'src');
			if (src) src.value = embed(src.value, directory);

			// Pandoc allocates heading IDs separately in each Markdown cell.
			const id = attr(node, 'id');
			if (isHeading(node) && id) {
				const base = id.value;
				for (let i = 1; anchors.has(id.value); i++) id.value = base + '-' + i;
				anchors.add(id.value);
			}
			if (!markdown) continue;
			const href = attr(node, 'href');
			if (node.tagName === 'a' && href) href.value = notebookLink(href.value);
			if (node.tagName === 'pre' && attr(node, 'class')?.value.split(/\s+/).includes('mermaid')) {
				diagrams.push(node);
			}
		}
	}
	if (diagrams.length) {
		const sources = diagrams.map(pre => pre.childNodes[0]?.childNodes?.[0]?.value ?? '');
		const svgs = await renderDiagrams(sources);
		diagrams.forEach((pre, i) => {
			const siblings = pre.parentNode.childNodes;
			siblings[siblings.indexOf(pre)] = parseFragment(svgs[i]).childNodes[0];
		});
	}
}

function assembleSections(cells, originals) {
	// A collapsed section can span many cells, ending at its next peer or ancestor.
	const parts = [];
	const levels = [];
	function closeSections(level) {
		while (levels.at(-1) >= level) {
			parts.push('</details>');
			levels.pop();
		}
	}
	for (const [i, cell] of originals.entries()) {
		const blocks = cells[i].childNodes.filter(node => node.tagName);
		if (cell.cell_type === 'code') {
			parts.push(codeCell(blocks, cell.metadata));
			continue;
		}
		// JupyterLab attaches the fold to the first heading of the highest rank.
		const fold = collapsedHeading(cell) && blocks.filter(isHeading)
			.sort((a, b) => a.tagName.localeCompare(b.tagName))[0];
		for (const block of blocks) {
			if (isHeading(block)) closeSections(Number(block.tagName[1]));
			if (block === fold) {
				levels.push(Number(block.tagName[1]));
				parts.push(`<details><summary>${serializeOuter(block)}</summary>`);
			} else {
				parts.push(serializeOuter(block));
			}
		}
	}
	closeSections(0);
	if (!parts.length) throw new Error('笔记没有可发布的正文。');
	return parts.join('\n');
}
