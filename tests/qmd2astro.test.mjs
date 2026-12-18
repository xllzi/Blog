import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

function fixture(t, filename = 'article.qmd') {
	const root = mkdtempSync(join(tmpdir(), 'blog-test-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const posts = join(root, 'src/content/posts');
	const source = join(root, 'notes', filename);
	mkdirSync(join(root, 'notes'));
	for (const name of ['scripts', 'src', 'package.json', 'tsconfig.json', 'astro.config.mjs']) {
		cpSync(name, join(root, name), {
			recursive: true,
			filter: path => resolve(path) !== resolve('src/content/posts'),
		});
	}
	mkdirSync(posts, { recursive: true });
	writeFileSync(join(posts, 'example.md'), '---\ntitle: Markdown 示例\ndate: "2024-02-28"\ncategory: 测试\n---\n示例正文');
	symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'dir');
	const run = (...args) => spawnSync(process.execPath, args, {
		cwd: root, encoding: 'utf8',
		env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', XDG_CACHE_HOME: join(root, 'cache') },
	});
	const convert = (...args) => run('scripts/qmd2astro', source, ...args);
	return { root, posts, source, run, convert };
}

test('rejects invalid metadata and colliding paths before executing code', t => {
	const { source, posts, convert } = fixture(t);
	writeFileSync(source, '---\ntitle: Hello\n---\n# Draft');
	writeFileSync(join(posts, 'occupied.json'), '{}');
	assert.match(convert('--date', '2026-02-29').stderr, /YYYY-MM-DD/);
	assert.match(convert('--slug', '../escape').stderr, /有效的文章地址/);
	assert.match(convert('--slug', 'example').stderr, /Markdown/);
	assert.match(convert('--slug', 'occupied').stderr, /拒绝覆盖/);
	assert.equal(readFileSync(join(posts, 'occupied.json'), 'utf8'), '{}');
});

test('rejects broken notebooks without overwriting a published post', t => {
	const { source, posts, convert } = fixture(t, 'article.ipynb');
	const file = join(posts, 'article.json');
	const previous = JSON.stringify({ generator: 'qmd2astro', html: 'old' });
	writeFileSync(file, previous);
	writeFileSync(source, '{"nbformat":4,"cells":[]}');
	assert.match(convert().stderr, /单元格/);
	writeFileSync(source, 'invalid JSON');
	assert.notEqual(convert().status, 0);
	assert.equal(readFileSync(file, 'utf8'), previous);
});

test('Quarto imports saved notebook outputs and never reruns cells', t => {
	if (spawnSync('quarto', ['--version']).error?.code === 'ENOENT') return t.skip('需要 Quarto CLI');
	const { source, posts, convert, run, root } = fixture(t, 'training.ipynb');
	const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
	const original = JSON.stringify({
		nbformat: 4, nbformat_minor: 5, metadata: {},
		cells: [
			{ id: 'config', cell_type: 'raw', metadata: {}, source: [
				'---\n', 'title: 训练记录\n', 'date: 2026-12-17\n', 'category: 草稿\n', 'execute:\n  enabled: true\n', '---',
			] },
			{ id: 'intro', cell_type: 'markdown', metadata: {}, source: '# 损失\n\n公式 $x$。' },
			{ id: 'experiment', cell_type: 'code', metadata: { jupyter: { outputs_hidden: true } }, execution_count: 5,
				source: 'raise RuntimeError("must not execute")',
				outputs: [
					{ output_type: 'stream', name: 'stdout', text: ['saved loss = 0.25\n'] },
					{ output_type: 'display_data', metadata: {}, data: { 'image/png': png } },
				],
			},
		],
	});
	writeFileSync(source, original);
	const result = convert('--category', '深度学习');
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(source, 'utf8'), original);
	const article = JSON.parse(readFileSync(join(posts, 'training.json'), 'utf8'));
	assert.equal(article.title, '训练记录');
	assert.equal(article.date, '2026-12-17');
	assert.equal(article.category, '深度学习');
	assert.match(article.html, /<h2[^>]*>损失/);
	assert.match(article.html, /<math display="inline"/);
	assert.match(article.html, /raise RuntimeError/);
	assert.match(article.html, /saved loss = 0\.25/);
	assert.match(article.html, /src="data:image\/png;base64,/);
	assert.doesNotMatch(article.html, /resource-path|title:|<script/);
	const build = run('node_modules/.bin/astro', 'build');
	assert.equal(build.status, 0, build.stderr);
	const page = readFileSync(join(root, 'dist/posts/training/index.html'), 'utf8');
	assert.match(page, /raise RuntimeError[\s\S]*<details><summary>查看输出<\/summary>[\s\S]*saved loss = 0\.25[\s\S]*data:image\/png[\s\S]*<\/details>/);
	assert.equal(page.match(/<details>/g)?.length, 1);
	assert.match(page, /<mjx-container/);
});

test('JupyterLab folds nest, stop at peer headings and keep code and output independent', t => {
	if (spawnSync('quarto', ['--version']).error?.code === 'ENOENT') return t.skip('需要 Quarto CLI');
	const { source, posts, convert } = fixture(t, 'folds.ipynb');
	const markdown = (source, collapsed = false) => ({
		cell_type: 'markdown', source, metadata: { 'jp-MarkdownHeadingCollapsed': collapsed },
	});
	const code = (source, metadata, text) => ({
		cell_type: 'code', source, metadata, execution_count: 1,
		outputs: text ? [{ output_type: 'stream', name: 'stdout', text: [text] }] : [],
	});
	const original = JSON.stringify({
		nbformat: 4, nbformat_minor: 4, metadata: {},
		cells: [
			markdown('# 学习笔记'),
			markdown('## **训练**\n\n说明', true),
			code('#| code-fold: show\ntrain()', { jupyter: { source_hidden: true } }, 'visible'),
			markdown('### 记录', true),
			code('log()', { jupyter: { source_hidden: true, outputs_hidden: true } }, 'loss'),
			markdown('### 评价'),
			code('score()', { collapsed: true }, 'score'),
			markdown('## 下一节'),
			code('quiet()', { collapsed: true }),
			code('ordinary()', { collapsed: true, jupyter: { outputs_hidden: false } }, 'normal'),
			markdown('::: {.callout-note collapse="true" icon="false"}\n## 旧写法'),
			code('other()', {}, 'result'),
			markdown(':::'),
			markdown('## 结尾', true),
			markdown('最后一段'),
		],
	});
	writeFileSync(source, original);
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(source, 'utf8'), original);
	const { html } = JSON.parse(readFileSync(join(posts, 'folds.json'), 'utf8'));
	assert.doesNotMatch(html, /qmd2astro-fold|qmd2astro-section|<details open/);
	assert.match(html, /<summary>\s*<h3[^>]*><strong>训练<\/strong><\/h3>/);
	// Keep just the visible text and disclosure boundaries to check the entire nesting.
	const structure = html.replace(/<details\b[^>]*>/g, '[').replaceAll('</details>', ']')
		.replace(/<[^>]+>/g, '').replace(/\s/g, '');
	assert.equal(structure, '[训练说明[查看代码train()]visible[记录[查看代码log()][查看输出loss]]评价score()[查看输出score]]' +
		'下一节quiet()ordinary()normal[旧写法other()result][结尾最后一段]');
});

test('notebooks accept a leading heading or YAML in a Markdown cell', t => {
	if (spawnSync('quarto', ['--version']).error?.code === 'ENOENT') return t.skip('需要 Quarto CLI');
	const { source, posts, convert } = fixture(t, 'sample.ipynb');
	const publish = markdown => {
		writeFileSync(source, JSON.stringify({
			nbformat: 4, nbformat_minor: 4, metadata: {},
			cells: [{ cell_type: 'markdown', source: markdown, metadata: {} }],
		}));
		const result = convert('--slug', 'notes');
		assert.equal(result.status, 0, result.stderr);
		return JSON.parse(readFileSync(join(posts, 'notes.json'), 'utf8'));
	};
	const first = publish(['# 实验笔记\n', '\n', '第一段']);
	assert.equal(first.title, '实验笔记');
	assert.match(first.html, /第一段/);
	assert.doesNotMatch(first.html, /实验笔记/);
	const second = publish('---\ntitle: 新标题\n---\n# 第一节\n\n第二段');
	assert.equal(second.title, '新标题');
	assert.match(second.html, /<h2[^>]*>第一节/);
	assert.match(second.html, /第二段/);
	assert.equal(publish('仅正文').title, 'sample');
});

test('Quarto embeds local media, preserves folds and builds alongside Markdown', t => {
	if (spawnSync('quarto', ['--version']).error?.code === 'ENOENT') return t.skip('需要 Quarto CLI');
	const { source, posts, root, run, convert } = fixture(t);
	const file = join(posts, 'article.json');
	const draft = `---
title: "学习笔记"
---
# 公式

行内公式 $x < y$。

$$
\\begin{bmatrix}a & b \\\\ c & d\\end{bmatrix}
$$
# 结果

::: {.callout-note collapse="true"}
## 记录

已完成
:::

![圆](circle.svg)
`;
	writeFileSync(source, draft);
	writeFileSync(join(root, 'notes/article.html'), 'original');
	writeFileSync(join(root, 'notes/circle.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
	const first = convert('--date', '2024-02-29', '--category', '数学');
	assert.equal(first.status, 0, first.stderr);
	const { html } = JSON.parse(readFileSync(file, 'utf8'));
	assert.match(html, /<math display="block"/);
	assert.match(html, /<h2[^>]*>结果/);
	assert.match(html, /<details><summary>\s*记录/);
	assert.match(html, /src="data:image\/svg\+xml/);
	assert.doesNotMatch(html, /<html|<body|<script|<h1/);
	assert.equal(readFileSync(source, 'utf8'), draft);
	assert.equal(readFileSync(join(root, 'notes/article.html'), 'utf8'), 'original');

	writeFileSync(source, draft.replace('已完成', '更新成功'));
	const again = convert();
	assert.equal(again.status, 0, again.stderr);
	const snapshot = readFileSync(file, 'utf8');
	assert.equal(JSON.parse(snapshot).date, '2024-02-29');
	assert.equal(JSON.parse(snapshot).category, '数学');
	writeFileSync(source, draft.replace('circle.svg', 'missing.svg'));
	assert.notEqual(convert().status, 0);
	assert.equal(readFileSync(file, 'utf8'), snapshot);

	const build = run('node_modules/.bin/astro', 'build');
	assert.equal(build.status, 0, build.stderr);
	const page = path => readFileSync(join(root, 'dist', path, 'index.html'), 'utf8');
	assert.match(page(''), /href="\/posts\/article\/"/);
	assert.match(page('posts/article'), /<details><summary>[\s\S]*更新成功/);
	const article = page('posts/article');
	assert.equal(article.match(/<mjx-container\b/g)?.length, 2);
	assert.match(article, /<mjx-container[^>]*display="true"[^>]*><svg/);
	assert.match(article, /data-mml-node="mtable"/);
	assert.match(article, /<span class="math-source"><math/);
	assert.doesNotMatch(article, /<script[^>]*mathjax|data-mml-node="merror"/i);
	assert.doesNotMatch(page('posts/example'), /<mjx-container|MJX-SVG-global-cache/);
	assert.match(page('posts/example'), /示例正文/);
});
