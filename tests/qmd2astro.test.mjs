import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

function fixture(t) {
	const root = mkdtempSync(join(tmpdir(), 'blog-test-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const posts = join(root, 'src/content/posts');
	const source = join(root, 'notes/article.qmd');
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
