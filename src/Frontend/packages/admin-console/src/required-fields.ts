/**
 * Required fields in the admin and designer forms: on Save, every empty `required` field gets a
 * red border and a message under it ("Product name is required."), the first one takes focus,
 * and the form is not submitted. The mark goes as soon as the field is filled. Forms opt in with
 * the usual classes (`feedback-grid`, `feedback-panel`, `feedback-confirm`) or `data-validate`.
 */
const FORM = "form.feedback-grid, form.feedback-panel, form.feedback-confirm, form[data-validate], form.split-action"
const FIELD = "input, select, textarea"
const MESSAGE = "field-error"

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function isEmpty(control: Control): boolean {
  if (control instanceof HTMLInputElement) {
    if (control.type === "checkbox" || control.type === "radio") return !control.checked
    if (control.type === "file") return !control.files?.length
  }
  return control.value.trim() === ""
}

/** The field's visible name: its label's own text, without the control, hints and icons. */
function nameOf(control: Control): string {
  const label = control.closest("label")
  if (!label) return control.getAttribute("aria-label") ?? "This field"
  const copy = label.cloneNode(true) as HTMLElement
  copy.querySelectorAll(`${FIELD}, datalist, small, button, svg, .${MESSAGE}`).forEach(node => node.remove())
  return (copy.textContent ?? "").replace(/\*/g, "").trim() || control.getAttribute("aria-label") || "This field"
}

/** Where the message goes: after the control's own wrapper (select arrow, password box). */
function hostOf(control: Control): Element {
  const wrapper = control.closest(".catalogue-select-control, .feedback-password")
  if (wrapper) return wrapper
  const parent = control.parentElement
  return parent && parent.tagName !== "LABEL" ? parent : control
}

function clear(control: Control) {
  control.removeAttribute("aria-invalid")
  control.removeAttribute("aria-describedby")
  if (control.dataset.namedByMark) { control.removeAttribute("aria-label"); delete control.dataset.namedByMark }
  hostOf(control).parentElement?.querySelectorAll(`.${MESSAGE}`).forEach(node => {
    if (node instanceof HTMLElement && node.dataset.for === (control.name || control.id)) node.remove()
  })
}

function mark(control: Control) {
  clear(control)
  control.setAttribute("aria-invalid", "true")
  // The message sits inside the label: keep the field's name as it was and describe it by the message.
  if (!control.hasAttribute("aria-label")) { control.setAttribute("aria-label", nameOf(control)); control.dataset.namedByMark = "1" }
  const note = document.createElement("small")
  note.className = MESSAGE
  note.dataset.for = control.name || control.id
  note.id = `${control.name || control.id || "field"}-error`
  control.setAttribute("aria-describedby", note.id)
  note.setAttribute("role", "alert")
  note.textContent = `${nameOf(control)} is required.`
  hostOf(control).after(note)
}

let installed = false

export function installRequiredFields() {
  if (installed || typeof document === "undefined") return
  installed = true
  document.addEventListener("submit", event => {
    const form = event.target
    if (!(form instanceof HTMLFormElement) || !form.matches(FORM)) return
    const missing = [...form.querySelectorAll<Control>(FIELD)].filter(control => control.required && !control.disabled && isEmpty(control))
    form.querySelectorAll<Control>(FIELD).forEach(control => { if (!missing.includes(control)) clear(control) })
    if (!missing.length) return
    event.preventDefault()
    event.stopImmediatePropagation()
    missing.forEach(mark)
    missing[0]?.focus()
  }, true)
  const refresh = (event: Event) => {
    const control = event.target
    if (control instanceof HTMLElement && control.matches(FIELD) && control.getAttribute("aria-invalid") === "true" && !isEmpty(control as Control)) clear(control as Control)
  }
  document.addEventListener("input", refresh, true)
  document.addEventListener("change", refresh, true)
}

installRequiredFields()
