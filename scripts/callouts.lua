-- Replace Bootstrap collapses with native disclosure widgets.
function Callout(el)
  if el.collapse == nil then return nil end
  local open = tostring(el.collapse) == "false" and " open" or ""
  local title = quarto.utils.as_inlines(el.title)
  if #title == 0 then title = {pandoc.Str(el.type or "Note")} end
  local blocks = pandoc.Blocks({
    pandoc.RawBlock("html", "<details" .. open .. "><summary>"),
    pandoc.Plain(title),
    pandoc.RawBlock("html", "</summary>")
  })
  blocks:extend(quarto.utils.as_blocks(el.content))
  blocks:insert(pandoc.RawBlock("html", "</details>"))
  return blocks
end
