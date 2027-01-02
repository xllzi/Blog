import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function notebook(...sources) {
	return JSON.stringify({
		nbformat: 4, nbformat_minor: 5, metadata: {},
		cells: sources.map((source, i) => ({ id: 'cell-' + i, cell_type: 'markdown', metadata: {}, source })),
	});
}

function fixture(t, filename = 'article.ipynb') {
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
	const convert = (...args) => run('scripts/import-notebook', source, ...args);
	return { root, posts, source, run, convert };
}

test('rejects invalid metadata and colliding paths before rendering', t => {
	const { source, posts, convert } = fixture(t);
	writeFileSync(source, notebook('# Hello\nDraft'));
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
	writeFileSync(source, notebook('# 正文\n\n<script>alert(1)</script>'));
	assert.match(convert().stderr, /脚本/);
	assert.equal(readFileSync(file, 'utf8'), previous);
});

test('imports saved notebook outputs and never reruns cells', t => {
	const { source, posts, convert, run, root } = fixture(t, 'training.ipynb');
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
	assert.match(page, /<details\b[^>]*\bopen\b[^>]*>[\s\S]*raise RuntimeError[\s\S]*<\/details>\s*<details><summary>查看输出<\/summary>[\s\S]*saved loss = 0\.25[\s\S]*data:image\/png[\s\S]*<\/details>/);
	assert.equal(page.match(/<details\b/g)?.length, 2);
	assert.match(page, /<mjx-container/);
});

test('native notebook Markdown preserves lists, quotes, tables, math and both kinds of images', t => {
	const { source, posts, convert, root } = fixture(t, 'native.ipynb');
	writeFileSync(join(root, 'notes/local.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
	const original = JSON.stringify({
		nbformat: 4, nbformat_minor: 4, metadata: {},
		cells: [{
			cell_type: 'markdown', metadata: {}, attachments: { 'dot.png': { 'image/png': png } },
			source: String.raw`# 原生笔记
**列表**
- 第一条
- 第二条

正文
> 引用

| a | b |
|---|---|
| 1 | 2 |

行内 $x$ 和 \(y\)

$$x^2$$

\[y^2\]

![本地](./local.svg)

![附件](attachment:dot.png)`,
		}],
	});
	writeFileSync(source, original);
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(source, 'utf8'), original);
	const { title, html } = JSON.parse(readFileSync(join(posts, 'native.json'), 'utf8'));
	assert.equal(title, '原生笔记');
	assert.match(html, /<strong>列表<\/strong>[\s\S]*<ul>\s*<li>第一条/);
	assert.match(html, /<blockquote>\s*<p>引用/);
	assert.match(html, /<table\b/);
	assert.equal(html.match(/<math display="inline"/g)?.length, 2);
	assert.equal(html.match(/<math display="block"/g)?.length, 2);
	assert.match(html, /src="data:image\/svg\+xml/);
	assert.ok(html.includes('data:image/png;base64,' + png));
});

test('pasted attachments with identical names stay local to their Markdown cell', t => {
	const { source, posts, convert } = fixture(t);
	const images = [png, 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='];
	const cells = images.map(data => ({
		cell_type: 'markdown', source: '![plot](attachment:plot.png)', metadata: {},
		attachments: { 'plot.png': { 'image/png': data } },
	}));
	writeFileSync(source, JSON.stringify({ nbformat: 4, nbformat_minor: 4, cells, metadata: {} }));
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	const { html } = JSON.parse(readFileSync(join(posts, 'article.json'), 'utf8'));
	assert.deepEqual([...html.matchAll(/src="data:image\/png;base64,([^"]+)"/g)].map(m => m[1]), images);
});

test('only relative notebook links use the target filename slug and keep their URL suffix', t => {
	const { source, posts, convert } = fixture(t, 'links.ipynb');
	const markdown = [
		'[文章](./example.ipynb) [同目录](Next.ipynb#Part-1)',
		'[引用][ref] [中文](../深度学习/第一节.ipynb#标题)',
		'[外部](https://example.org/A.ipynb#B) [站外](//example.org/A.ipynb)',
		'[绝对](/other/A.ipynb) [本页](#A) [其他](./A.md) [查询](?file=A.ipynb)',
		'', '[ref]: ../notes/My%20Lesson!.ipynb?a=1&b=2#A%20B "Title"',
		'', '`[代码](./A.ipynb)`', '', '```text', '[示例](./A.ipynb)', '```',
	].join('\n');
	writeFileSync(source, JSON.stringify({
		nbformat: 4, nbformat_minor: 4, metadata: {},
		cells: [{ cell_type: 'markdown', metadata: {}, source: markdown }],
	}));
	const result = convert('--slug', 'custom');
	assert.equal(result.status, 0, result.stderr);
	const { html } = JSON.parse(readFileSync(join(posts, 'custom.json'), 'utf8'));
	assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map(match => match[1]), [
		'/posts/example/', '/posts/next/#Part-1', '/posts/my-lesson/?a=1&amp;b=2#A%20B', '/posts/第一节/#标题',
		'https://example.org/A.ipynb#B', '//example.org/A.ipynb', '/other/A.ipynb', '#A', './A.md', '?file=A.ipynb',
	]);
	assert.match(html, /title="Title"/);
	assert.ok(html.includes('[代码](./A.ipynb)') && html.includes('[示例](./A.ipynb)'));
});

test('native Mermaid fences become static SVG, leaving examples and code cells alone', t => {
	if (!process.env.CHROMIUM_PATH && !existsSync('/usr/bin/chromium')) return t.skip('需要 Chromium');
	const { source, posts, convert, run, root } = fixture(t, 'diagrams.ipynb');
	const original = JSON.stringify({
		nbformat: 4, nbformat_minor: 4, metadata: {},
		cells: [
			{ cell_type: 'markdown', metadata: {}, source: [
				'# 图示\n', '说明\n', '```mermaid\n', 'flowchart LR\n', ' A --> B\n', '```\n',
				'\n', '```mermaid\n', '%%{init: {"theme":"neutral"}}%%\n', 'flowchart TD\n', ' C --> D\n', '```',
			] },
			{ cell_type: 'markdown', metadata: {}, source: '````markdown\n```mermaid\nliteral\n```\n````' },
			{ cell_type: 'code', metadata: {}, execution_count: null, outputs: [],
				source: 's = """\n```mermaid\nexample\n```\n"""' },
		],
	});
	writeFileSync(source, original);
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(source, 'utf8'), original);
	const { html } = JSON.parse(readFileSync(join(posts, 'diagrams.json'), 'utf8'));
	assert.equal(html.match(/<svg id="mermaid-figure-\d+"/g)?.length, 2);
	assert.doesNotMatch(html, /<script\b|Syntax error/i);
	assert.ok(html.includes('```mermaid\nliteral') && html.includes('```mermaid\nexample'));
	const build = run('node_modules/.bin/astro', 'build');
	assert.equal(build.status, 0, build.stderr);
	const page = readFileSync(join(root, 'dist/posts/diagrams/index.html'), 'utf8');
	assert.equal(page.match(/<svg id="mermaid-figure-\d+"/g)?.length, 2);
});

// Mark initially open disclosures with [+ to check both state and nesting.
function foldStructure(html) {
	return html.replace(/<details\b[^>]*>/g, tag => /\bopen\b/.test(tag) ? '[+' : '[')
		.replaceAll('</details>', ']')
		.replace(/<[^>]+>/g, '').replace(/\s/g, '');
}

test('JupyterLab folds nest, stop at peer headings and keep code and output independent', t => {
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
			code('train()', { jupyter: { source_hidden: true } }, 'visible'),
			markdown('### 记录', true),
			code('log()', { jupyter: { source_hidden: true, outputs_hidden: true } }, 'loss'),
			markdown('### 评价'),
			code('score()', { collapsed: true }, 'score'),
			markdown('## 下一节'),
			code('quiet()', { collapsed: true }),
			code('ordinary()', { collapsed: true, jupyter: { source_hidden: false, outputs_hidden: false } }, 'normal'),
			markdown('## 结尾', true),
			markdown('最后一段'),
		],
	});
	writeFileSync(source, original);
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(source, 'utf8'), original);
	const { html } = JSON.parse(readFileSync(join(posts, 'folds.json'), 'utf8'));
	assert.match(html, /<summary>\s*<h3[^>]*><strong>训练<\/strong><\/h3>/);
	assert.equal(foldStructure(html), '[训练说明[查看代码train()]visible[记录[查看代码log()][查看输出loss]]评价[+查看代码score()][查看输出score]]' +
		'下一节[+查看代码quiet()][+查看代码ordinary()]normal[结尾最后一段]');
});

test('duplicate headings have unique targets across Markdown cells', t => {
	const { source, posts, convert } = fixture(t);
	writeFileSync(source, notebook('# 标题\n## 训练', '## 训练\n\n正文', '## 训练'));
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	const { html } = JSON.parse(readFileSync(join(posts, 'article.json'), 'utf8'));
	assert.deepEqual([...html.matchAll(/<h3 id="([^"]+)"/g)].map(m => m[1]), ['训练', '训练-1', '训练-2']);
	assert.ok(html.startsWith('<h3'));
});

test('rejects other input formats and leaves unselected notebooks alone', t => {
	const { source, posts, root, run, convert } = fixture(t);
	assert.match(run('scripts/import-notebook', 'old.qmd').stderr, /ipynb/);
	writeFileSync(join(root, 'notes/draft.ipynb'), notebook('# 草稿\n内容'));
	writeFileSync(source, notebook('# 公开\n[下篇](draft.ipynb)'));
	const result = convert();
	assert.equal(result.status, 0, result.stderr);
	const article = JSON.parse(readFileSync(join(posts, 'article.json'), 'utf8'));
	assert.equal(article.kind, 'notebook');
	assert.equal(article.category, '笔记');
	assert.match(article.date, /^\d{4}-\d{2}-\d{2}$/);
	assert.match(article.html, /href="\/posts\/draft\/"/);
	assert.equal(existsSync(join(posts, 'draft.json')), false);
});

test('notebooks accept a leading heading or YAML in a Markdown cell', t => {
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

test('updates legacy imports atomically and builds with Markdown and existing notes', t => {
	const { source, posts, root, run, convert } = fixture(t);
	const file = join(posts, 'article.json');
	const legacy = { title: '旧文章', date: '2024-02-29', category: '数学', generator: 'qmd2astro', html: '<h2 id="old">旧章</h2>' };
	writeFileSync(file, JSON.stringify(legacy));
	writeFileSync(join(posts, 'legacy.json'), JSON.stringify(legacy));
	const draft = notebook('# 学习笔记', String.raw`# 公式

行内公式 $x < y$。

$$
\begin{bmatrix}a & b \\ c & d\end{bmatrix}
$$

# 结果

更新成功

![圆](circle.svg)`);
	writeFileSync(source, draft);
	writeFileSync(join(root, 'notes/circle.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
	const first = convert();
	assert.equal(first.status, 0, first.stderr);
	assert.equal(readFileSync(source, 'utf8'), draft);
	const snapshot = readFileSync(file, 'utf8');
	const { html, date, category, generator } = JSON.parse(snapshot);
	assert.equal(date, legacy.date);
	assert.equal(category, legacy.category);
	assert.equal(generator, 'import-notebook');
	assert.match(html, /src="data:image\/svg\+xml/);
	assert.doesNotMatch(html, /<html|<body|<script|<h1/);
	assert.equal(convert().status, 0);
	assert.equal(readFileSync(file, 'utf8'), snapshot);
	writeFileSync(source, draft.replace('circle.svg', 'missing.svg'));
	assert.notEqual(convert().status, 0);
	assert.equal(readFileSync(file, 'utf8'), snapshot);

	const build = run('node_modules/.bin/astro', 'build');
	assert.equal(build.status, 0, build.stderr);
	const page = path => readFileSync(join(root, 'dist', path, 'index.html'), 'utf8');
	assert.match(page(''), /id="art"/);
	assert.match(page(''), /href="\/posts\/"[^>]*>文章<\/a>/);
	assert.doesNotMatch(page(''), /href="\/posts\/article\/"/);
	assert.match(page('posts'), /href="\/posts\/article\/"/);
	assert.doesNotMatch(page('posts'), /id="art"/);
	assert.match(page('posts/article'), /href="\/posts\/"[^>]*>返回目录<\/a>/);
	assert.match(page('posts/article'), /更新成功/);
	assert.match(page('posts/legacy'), /href="#old"/);
	assert.match(page('posts/legacy'), /data-variant="notebook"/);
	assert.match(page('posts/example'), /data-variant="article"/);
	const article = page('posts/article');
	assert.match(article, /<nav[^>]*aria-label="本文目录"/);
	for (const title of ['公式', '结果']) {
		assert.ok(article.includes(`href="#${encodeURIComponent(title)}"`));
	}
	assert.doesNotMatch(page('posts/example'), /aria-label="本文目录"/);
	assert.equal(article.match(/<mjx-container\b/g)?.length, 2);
	assert.match(article, /<mjx-container[^>]*display="true"[^>]*><svg/);
	assert.match(article, /data-mml-node="mtable"/);
	assert.match(article, /<span class="math-source"><math/);
	assert.doesNotMatch(article, /<script[^>]*mathjax|data-mml-node="merror"/i);
	assert.doesNotMatch(page('posts/example'), /<mjx-container|MJX-SVG-global-cache/);
	assert.match(page('posts/example'), /示例正文/);
});
