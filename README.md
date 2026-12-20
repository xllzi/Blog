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

## 从 JupyterLab 导入笔记

在 JupyterLab 里写作、运行并保存 `.ipynb`，然后在博客根目录导入。脚本只读取已保存的单元格和输出，不修改源笔记，也不重新执行代码。清空或尚未保存的输出不会出现在博客中。

首次使用先运行 `npm ci`，并在本机安装 Quarto CLI。脚本在内部调用 Quarto 渲染。Mermaid 图还需要 Chromium，必要时用 `QUARTO_CHROMIUM` 指定可执行文件路径。

```sh
./scripts/qmd2astro ~/ai/dl/work/s1/neuro-network-construct.ipynb --category 深度学习
./scripts/qmd2astro ~/ai/dl/work/s1/neuro-network-learning.ipynb --category 深度学习
npm run build
```

也可以在笔记目录执行 `~/Projects/Blog/scripts/qmd2astro learning.ipynb`。命令只更新博客里的文章文件，不提交 Git 或部署网站。

### Markdown 单元格

下面的示例可以直接写在 JupyterLab 中，无需 YAML 头或 Quarto 指令。

````markdown
# 一个神经网络是如何学习的？

先看[神经网络的构成](./neuro-network-construct.ipynb#神经网络的构成)。

```mermaid
flowchart LR
    输入 --> 模型 --> 预测
```

预测值为 $y = f(x)$。
````

- 标题取自首个 Markdown 单元格开头的 `# 标题`，这一行不会在正文重复。没有标题时用文件名。正文中的标题在博客中下移一级。
- 列表、引用、表格和普通代码块使用 Markdown 语法。行内公式可写 `$x$` 或 `\(x\)`，独立公式可写 `$$x^2$$` 或 `\[x^2\]`。
- 标为 `mermaid` 的代码块在导入时转成内嵌 SVG。未标语言的代码块保留原文。
- 相对链接按目标文件名生成地址。例如 `../notes/My%20Model.ipynb#loss` 对应 `/posts/my-model/#loss`。保留查询参数和锚点，外链、站点绝对路径和页内链接保持原样。锚点需与博客中目标标题的 ID 一致。
- 脚本不会顺着链接导入其他笔记。请分别导入每篇文章。不同目录下的同名笔记共用默认地址。如果目标使用自定义 `--slug`，链接中请直接写对应的 `/posts/自定义地址/`。
- 图片可以用相对路径，如 `![示意图](./images/model.png)`，也可以直接粘贴为 Jupyter 附件。两者和已保存的静态图片输出都会嵌入正文。

### 文章信息与折叠

- `--date 2026-12-16` 和 `--category 深度学习` 优先于笔记中的 `date` 和 `category`。两处都省略时沿用已导入的值，首次导入使用本地当天和“笔记”。
- 文件名决定地址。例如 `learning.ipynb` 生成 `src/content/posts/learning.json`，对应 `/posts/learning/`。用 `--slug neural-network` 可以另选地址。相同地址会更新已有的导入结果，保留原有 Markdown 文章。

在 JupyterLab 中点击代码或输出左侧的折叠条，保存 `.ipynb` 后重新导入。代码和输出的折叠状态相互独立，无需添加 Quarto 指令。

- 每个代码单元格默认展开，读者可以点击“查看代码”收起或展开。在 JupyterLab 中收起的代码（`jupyter.source_hidden: true`）在博客中也默认收起。Markdown 单元格里的普通代码块保持原样。
- 输出默认直接显示。想让博客默认收起训练日志，只需在 JupyterLab 中折叠输出。读者可以点击“查看输出”展开同一次运行的所有输出。

折叠只改变初始显示状态，内容仍会发布到网页。已有文章需要重新导入才能获得新的代码折叠控件。

要连同说明和多个单元格一起收起，在 Markdown 单元格中写一个标题（如 `### 查看训练记录`），用标题旁的箭头折叠并保存。博客中的折叠范围延续到下一个同级或更高级标题之前，支持嵌套。

### 旧笔记与构建

已有 `.ipynb` 中的 `#| code-fold` 和 `#| code-summary` 仍可使用，不会重复生成控件。默认行为等同于 `#| code-fold: show`。显式指定 `true` 会默认收起，`false` 会取消代码折叠控件。若 JupyterLab 已将代码标记为隐藏，则优先收起。

原有的 `{mermaid}` 和 Quarto 折叠块仍可使用。首个 Raw 或 Markdown 单元格中的 YAML 头优先于 Notebook 的 `metadata`。已有 `title` 时，正文保留开头的标题行。

仍可运行 `./scripts/qmd2astro learning.qmd` 导入 Quarto 文档。`.qmd` 须在 YAML 头中填写 `title`，并按文档配置执行代码，需要相应的计算环境。

日常只编辑原始笔记，重新运行导入命令即可。提交生成的 JSON 后，构建站点只需要 Node.js。运行 `npm test` 可以检查导入流程。未安装 Quarto 时跳过实测渲染，没有配置 `QUARTO_CHROMIUM` 且找不到 `/usr/bin/chromium` 时跳过 Mermaid 测试。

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
