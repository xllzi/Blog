# xllzi 的个人博客

Astro 静态博客。首页按年份列出文章，蓝色曲线叠出的几何图形随真实时间演化。布局、配色和动效约定见 [DESIGN.md](./DESIGN.md)。

## 写文章

在 `src/content/posts/` 下新建 Markdown 文件。文件名决定文章地址，例如 [hello.md](./src/content/posts/hello.md) 对应 `/posts/hello/`。

```markdown
---
title: 我的第一篇文章
date: "2026-12-13"
category: 随笔
---

这里开始写正文。

## 小节标题
```

标题、日期和分类均为必填项。使用 `YYYY-MM-DD` 格式的日期。页面会显示标题，正文从二级标题开始。构建时文章会自动进入目录，按日期从新到旧排列。

需要比正文更宽的插图时，可在 Markdown 顶层使用 `<figure class="wide">…</figure>`，最大宽度为 48rem。代码块和宽表格可以在各自的区域内横向滚动。

## 本地开发

使用 Node.js 22.23.4 或更高版本。在仓库根目录安装依赖并启动后台服务。

```sh
npm ci
npm run dev -- --background
```

终端会显示预览地址。管理后台服务时使用以下命令。

```sh
npm run dev -- status
npm run dev -- logs
npm run dev -- stop
```

运行 `npm run build` 生成静态文件。Cloudflare 的资源目录在 [wrangler.jsonc](./wrangler.jsonc) 中设置为 `dist/`。
