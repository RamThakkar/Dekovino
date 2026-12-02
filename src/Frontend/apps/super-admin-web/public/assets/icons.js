window.spaceIcons = function (root = document) {
  const createIcon = (name, size = 20, extra = "", filled = false) => {
    const definition = window.lucide?.icons?.[name]
    if (!definition) return null
    return window.lucide.createElement(["svg", {
      ...definition[1], width: size, height: size, "stroke-width": 2,
      "aria-hidden": "true", focusable: "false",
      class: `ui-icon ${extra}${filled ? " filled" : ""}`.trim(),
    }, definition[2]])
  }

  root.querySelectorAll('select:not([multiple])').forEach(select => {
    if (select.parentElement?.classList.contains("select-control")) return
    select.dataset.selectEnhanced = "true"
    const wrap = document.createElement("span")
    wrap.className = "select-control"
    select.before(wrap)
    wrap.append(select)
    const chevron = document.createElement("span")
    chevron.dataset.icon = "ChevronDown"
    chevron.dataset.size = "18"
    chevron.setAttribute("aria-hidden", "true")
    wrap.append(chevron)
  })

  root.querySelectorAll('input[type="file"]:not([data-file-enhanced])').forEach(input => {
    const wrap = document.createElement("span")
    wrap.className = "file-control"
    const icon = document.createElement("span")
    icon.dataset.icon = "Paperclip"
    icon.dataset.size = "20"
    const copy = document.createElement("span")
    copy.className = "file-control-copy"
    const name = document.createElement("strong")
    const help = document.createElement("small")
    copy.append(name, help)
    const action = document.createElement("span")
    action.className = "file-control-action"
    action.textContent = "Browse"
    const imageOnly = input.accept.includes("image/") && !input.accept.includes("application/")
    const update = () => {
      name.textContent = input.files?.[0]?.name || (imageOnly ? "Attach an image" : "Attach a file")
      help.textContent = input.files?.length ? "Choose a different file" : (input.accept.includes("application/pdf") ? "PDF or image" : imageOnly ? "JPG, PNG or WebP" : "Choose a file")
    }
    input.dataset.fileEnhanced = "true"
    input.before(wrap)
    wrap.append(icon, copy, action, input)
    input.addEventListener("change", update)
    update()
  })

  root.querySelectorAll('input[type="date"]:not([data-date-enhanced])').forEach(input => {
    const wrap = document.createElement("span")
    wrap.className = "date-control-lucide"
    const button = document.createElement("button")
    button.type = "button"
    button.setAttribute("aria-label", "Choose date")
    const icon = document.createElement("span")
    icon.dataset.icon = "CalendarDays"
    icon.dataset.size = "18"
    button.append(icon)
    input.dataset.dateEnhanced = "true"
    input.before(wrap)
    wrap.append(input, button)
    button.addEventListener("click", () => {
      if (typeof input.showPicker === "function") input.showPicker()
      else input.focus()
    })
  })

  root.querySelectorAll("[data-icon]").forEach(element => {
    const icon = createIcon(element.dataset.icon, Number(element.dataset.size) || 20, element.className)
    if (icon) element.replaceWith(icon)
  })

  if (document.body.dataset.legacyIcons !== "true") return
  const names = { "↗": "ArrowUpRight", "→": "ArrowRight", "♡": "Heart", "♥": "Heart", "☰": "List", "▦": "Grid2X2", "✓": "Check", "+": "Plus", "×": "X" }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.parentElement.closest("select,option,input,textarea,script,style,svg,.ui-icon") && (!node.textContent.includes("×") || node.parentElement.closest(".close")) && /[↗→♡♥☰▦✓+×]/.test(node.textContent)) nodes.push(node)
  }
  nodes.forEach(node => {
    const fragment = document.createDocumentFragment()
    node.textContent.split(/([↗→♡♥☰▦✓+×])/).forEach(part => {
      const icon = names[part] && createIcon(names[part], 20, "", part === "♥")
      fragment.append(icon || document.createTextNode(part))
    })
    node.replaceWith(fragment)
  })
}
