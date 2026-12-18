# xllzi 的个人博客

Astro 静态博客。首页按年份列出文章，蓝色曲线叠出的几何图形随真实时间演化。布局、配色和动效约定见 [DESIGN.md](./DESIGN.md)。

## 写文章

在 `src/content/posts/` 下新建 Markdown 文件。文件名决定文章地址，例如 `first-post.md` 对应 `/posts/first-post/`。该目录中的文章都会随构建发布。导入测试只在临时目录中生成示例文章。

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

## 用 Quarto 导入笔记

在博客根目录运行 `npm ci` 后，可以从任意目录导入可信的 Quarto 文档（`.qmd`）或 Jupyter Notebook（`.ipynb`）。两种格式都需要 Quarto CLI。Mermaid 图还需要本机 Chromium，必要时用 `QUARTO_CHROMIUM` 指定可执行文件路径。

```sh
./scripts/qmd2astro ~/ai/dl/work/s1/learning.qmd --category 深度学习
./scripts/qmd2astro ~/ai/dl/work/s1/training.ipynb --category 深度学习
npm run build
```

也可以在笔记目录执行 `~/Projects/Blog/scripts/qmd2astro learning.qmd`。命令只更新博客里的文章文件，不提交 Git 或部署网站。

- `.qmd` 在 YAML 头中填写 `title`。Quarto 按文档配置执行代码，需要相应的计算环境。
- `.ipynb` 只导入已保存的代码和输出，不重新运行单元格。想更新图表或结果时，先在 Jupyter 中运行并保存。首个 Raw 或 Markdown 单元格可写 YAML 头，优先于 Notebook 的 `metadata`。没有 `title` 时，脚本会提取首个 Markdown 单元格开头的 `# 标题` 作为文章标题，并从正文中移除这一行。如果也没有这样的标题，就使用不带扩展名的文件名。
- 正文首层章节用 `#`，导入后从二级标题开始。
- `--date 2026-12-16` 和 `--category 深度学习` 优先于笔记中的 `date` 和 `category`。两处都省略时沿用已导入的值，首次导入使用本地当天和“笔记”。
- 文件名决定地址。例如 `learning.qmd` 生成 `src/content/posts/learning.json`，对应 `/posts/learning/`。用 `--slug neural-network` 可以另选地址。相同地址会更新已有的导入结果，保留原有 Markdown 文章。

想让博客默认收起训练日志，可以在 JupyterLab 中点击输出左侧的折叠条，保存 `.ipynb` 后再导入。读者可以点击“查看输出”展开同一次运行的所有输出。代码也能单独折叠。折叠只改变初始显示状态，内容仍会发布到网页。

要连同说明和多个单元格一起收起，在 Markdown 单元格中写一个标题（如 `### 查看训练记录`），用标题旁的箭头折叠并保存。博客中的折叠范围延续到下一个同级或更高级标题之前，支持嵌套。已有的 Quarto 折叠块可以继续使用。

日常只编辑原始笔记，重新运行导入命令即可。提交生成的 JSON 后，构建站点只需要 Node.js。运行 `npm test` 可以检查导入流程，未安装 Quarto 时跳过实测渲染。

导入时，Pandoc 把 TeX 源码保存在 MathML 注释中。构建时，Astro 使用 MathJax 4 将这些公式排成内嵌 SVG，同时为屏幕阅读器保留 MathML。读者无需加载 MathJax 脚本或数学字体。已保留 TeX 注释的文章只需重新构建，无需再次导入。

脚本在临时工程中渲染，使用笔记同目录的 `_environment`，代码以笔记目录为工作目录。它使用博客自己的格式和过滤器，不继承原项目的 `_quarto.yml`。Mermaid 转为 SVG，本地图片嵌入正文。依赖外部脚本的交互组件不在支持范围内。Astro 会直接插入导出的 HTML，请只导入可信内容。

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
