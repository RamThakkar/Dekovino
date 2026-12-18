import { useCatalogueMutation, useCategories, type Category } from "@dekovino/api-client"
import { QueryState, useApi, useSession } from "@dekovino/app-shell"
import { FeedbackTable } from "@dekovino/portal-kit/FeedbackTable"
import { ModuleTitle } from "@dekovino/portal-kit/ModuleTitle"
import "@dekovino/portal-kit/catalogue-console.css"
import "@dekovino/portal-kit/feedback.css"
import { useState, type FormEvent } from "react"
import "./admin-console.css"
import { can } from "./permissions"
import { AccessRestricted, InputError, optional, text, useRun, type IconType, useClearOnChange, savedText } from "./shared"

/**
 * Product categories on the API: list (inactive ones too), add, rename, reorder, and switch
 * a category off or on (the API keeps categories; there is no delete). Follows
 * SuperAdmin.Categories.*.
 */
export function CategoryConsole({ Icon }: { Icon: IconType }) {
  const api = useApi()
  const { user } = useSession()
  const canView = can(user, "Categories")
  const canAdd = can(user, "Categories", "Add")
  const canEdit = can(user, "Categories", "Edit")
  const { run, error, setError } = useRun()
  const [editing, setEditing] = useState<Category | "new" | null>(null)
  useClearOnChange(setError, editing)
  const categories = useCategories(api.catalogue, true)
  const save = useCatalogueMutation(({ form, previous }: { form: FormData; previous: Category | null }) => {
    const sortOrder = Number(text(form, "sortOrder") || "0")
    return previous
      ? api.catalogue.updateCategory(previous.id, { name: text(form, "name"), sortOrder, isActive: form.get("isActive") === "on" })
      : api.catalogue.createCategory({ name: text(form, "name"), slug: optional(text(form, "slug")), sortOrder })
  })

  if (!canView) return <AccessRestricted />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const previous = editing && editing !== "new" ? editing : null
    const result = await run(async () => {
      if (!text(form, "name")) throw new InputError("Enter the category name.")
      if (!/^\d*$/.test(text(form, "sortOrder"))) throw new InputError("The display order is a whole number, 0 or more.")
      if (text(form, "slug") && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text(form, "slug"))) throw new InputError("Use lower-case letters, digits and single dashes in the slug, e.g. high-gloss.")
      return save.mutateAsync({ form, previous })
    }, category => savedText("Category", category.name, !!previous))
    if (result.ok) setEditing(null)
  }

  const current = editing && editing !== "new" ? editing : null
  return <section className="shared-catalogue feedback-console">
    <header className="catalogue-heading">
      <div>
        <p className="eyebrow">Admin / Catalogue</p>
        <ModuleTitle Icon={Icon} onBack={() => { if (editing) setEditing(null); else location.hash = "overview" }} label={editing ? "Back to categories" : "Back to dashboard"}>Product categories</ModuleTitle>
        <p>The categories brands, products and e-catalogues are filed under. Switch one off to hide it from new choices and the storefront.</p>
      </div>
      {!editing && canAdd && <button type="button" className="catalogue-button" onClick={() => { setEditing("new"); setError("") }}><Icon name="Plus" size={18} />Add category</button>}
    </header>
    {error && <p role="alert" className="catalogue-error">{error}</p>}
    {editing ? <form className="feedback-panel feedback-grid" key={current?.id ?? "new"} noValidate onSubmit={event => void submit(event)}>
        <h2 className="full">{current ? `Edit ${current.name}` : "Add category"}</h2>
        <label>Category name<input name="name" required maxLength={100} defaultValue={current?.name ?? ""} /></label>
        {current ? <label>Web address name<input value={current.slug} readOnly aria-describedby="category-slug-help" /><small id="category-slug-help">Fixed once created.</small></label>
          : <label>Web address name (optional)<input name="slug" maxLength={64} placeholder="decorative-laminates" /></label>}
        <label>Display order<input name="sortOrder" inputMode="numeric" defaultValue={current?.sortOrder ?? 0} /></label>
        {current && <label className="feedback-check"><input type="checkbox" name="isActive" defaultChecked={current.isActive} /> Active</label>}
        <div className="full feedback-actions">
          <button type="submit" className="catalogue-button" disabled={save.isPending} aria-busy={save.isPending}><Icon name="Save" size={18} />{save.isPending ? "Saving…" : "Save category"}</button>
          <button type="button" onClick={() => { setEditing(null); setError("") }}>Cancel</button>
        </div>
      </form>
      : <QueryState query={categories} label="the categories">{items => <FeedbackTable<Category> rows={items} Icon={Icon} label="Categories" initialSort="order"
          onOpen={row => { if (canEdit) { setEditing(row); setError("") } }} columns={[
            { key: "name", label: "Category", value: row => row.name, render: row => <strong className="table-record-name">{row.name}</strong> },
            { key: "slug", label: "Web address name", value: row => row.slug },
            { key: "order", label: "Display order", value: row => String(row.sortOrder).padStart(4, "0"), render: row => String(row.sortOrder) },
            { key: "status", label: "Status", value: row => (row.isActive ? "Active" : "Inactive"), render: row => <span className="table-status" data-status={row.isActive ? "Active" : "Inactive"}>{row.isActive ? "Active" : "Inactive"}</span> },
          ]} />}</QueryState>}
  </section>
}
