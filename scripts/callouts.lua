local function html(text)
  return pandoc.RawBlock("html", text)
end

-- Quarto otherwise rewrites /path and //host as relative URLs. Keep them
-- distinct from notebook paths until Node can apply the blog's slug rules.
function Link(el)
  if not quarto.doc.input_file:match("%.ipynb$") then return nil end
  local path = el.target:match("^[^?#]*")
  if path:match("^/") or (path:match("%.ipynb$") and not path:match("^%a[%w+.-]*:")) then
    el.target = "qmd2astro:" .. el.target
    return el
  end
end

-- Replace Bootstrap collapses with native disclosure widgets.
function Callout(el)
  if el.collapse == nil then return nil end
  local open = tostring(el.collapse) == "false" and " open" or ""
  local title = quarto.utils.as_inlines(el.title)
  if #title == 0 then title = {pandoc.Str(el.type or "Note")} end
  local blocks = pandoc.Blocks({
    html("<details" .. open .. "><summary>"),
    pandoc.Plain(title),
    html("</summary>")
  })
  blocks:extend(quarto.utils.as_blocks(el.content))
  blocks:insert(html("</details>"))
  return blocks
end

function Div(el)
  if el.classes:includes("qmd2astro-section") then
    -- JupyterLab uses the first heading at the shallowest level in a cell.
    local heading
    for _, block in ipairs(el.content) do
      if block.t == "Header" and (not heading or block.level < heading.level) then
        heading = block
      end
    end
    if heading then heading.attributes["qmd2astro-fold"] = "section" end
    return el.content
  end

  local fold = el.attributes["qmd2astro-fold"]
  if not fold or not el.classes:includes("cell") then return nil end
  el.attributes["qmd2astro-fold"] = nil
  local blocks = pandoc.Blocks({})
  local in_output = false
  for _, block in ipairs(el.content) do
    if block.t == "CodeBlock" and block.classes:includes("cell-code") and fold ~= "output" then
      -- Reuse Quarto's own fold so existing code-fold options never add a second toggle.
      block.attributes["code-fold"] = "true"
      block.attributes["code-summary"] = block.attributes["code-summary"] or "查看代码"
    elseif not in_output and fold ~= "source" and block.t == "Div" and block.classes:includes("cell-output") then
      -- A single run can produce multiple outputs, including plots and text.
      blocks:insert(html("<details><summary>查看输出</summary>"))
      in_output = true
    end
    blocks:insert(block)
  end
  if in_output then blocks:insert(html("</details>")) end
  el.content = blocks
  return el
end

-- Close nested sections at the next heading of equal or higher rank.
function Pandoc(doc)
  local blocks, levels = pandoc.Blocks({}), {}
  local function close_sections(level)
    while #levels > 0 and levels[#levels] >= level do
      blocks:insert(html("</details>"))
      table.remove(levels)
    end
  end
  for _, block in ipairs(doc.blocks) do
    if block.t == "Header" then close_sections(block.level) end
    if block.t == "Header" and block.attributes["qmd2astro-fold"] == "section" then
      block.attributes["qmd2astro-fold"] = nil
      table.insert(levels, block.level)
      blocks:insert(html("<details><summary>"))
      blocks:insert(block)
      blocks:insert(html("</summary>"))
    else
      blocks:insert(block)
    end
  end
  close_sections(0)
  doc.blocks = blocks
  return doc
end
