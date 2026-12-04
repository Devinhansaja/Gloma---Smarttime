import { requirePermission } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { listCategories } from "@/server/catalog/service";
import { saveCategoryAction } from "@/server/catalog/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Categories" };

export default async function Categories() {
  await requirePermission("categories.manage", "/admin/categories");
  const cats = await listCategories(await getDb());
  const names = new Map(cats.map((c) => [c.id, c.name]));
  return (
    <>
      <PageHead kicker="Admin" title="Categories" lead="Suppliers choose one of these for each product. The web address is used in CSV imports and later in the shop." />
      <div className="p-grid">
        <section className="p-card"><h2>All categories</h2>
          {cats.length === 0 ? <Empty>No categories yet.</Empty> : (
            <div style={{ display: "grid", gap: ".8rem" }}>
              {cats.map((c) => (
                <details key={c.id} className="p-card" style={{ margin: 0 }}>
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>{c.parentId ? `${names.get(c.parentId)} › ` : ""}{c.name} <span className="mono" style={{ color: "var(--muted)", fontWeight: 400 }}>/{c.slug}</span>{!c.active && " (hidden)"}</summary>
                  <div style={{ marginTop: ".8rem" }}><CategoryForm cats={cats} c={c} /></div>
                </details>
              ))}
            </div>
          )}
        </section>
        <aside className="p-card"><h2>Add a category</h2><CategoryForm cats={cats} /></aside>
      </div>
    </>
  );
}

function CategoryForm({ cats, c }: { cats: Awaited<ReturnType<typeof listCategories>>; c?: Awaited<ReturnType<typeof listCategories>>[number] }) {
  const p = c?.id ?? "new";
  return (
    <ActionForm action={saveCategoryAction} success="Saved." reset={!c}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="p-row">
        <div className="s-field"><label htmlFor={`n-${p}`}>Name</label><input id={`n-${p}`} name="name" defaultValue={c?.name} /><FieldError name="name" /></div>
        <div className="s-field"><label htmlFor={`s-${p}`}>Web address</label><input id={`s-${p}`} name="slug" defaultValue={c?.slug} className="mono" /><FieldError name="slug" /></div>
      </div>
      <div className="p-row">
        <div className="s-field"><label htmlFor={`p-${p}`}>Parent</label>
          <select id={`p-${p}`} name="parentId" defaultValue={c?.parentId ?? ""}><option value="">None (top level)</option>{cats.filter((x) => x.id !== c?.id && !x.parentId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><FieldError name="parentId" /></div>
        <div className="s-field"><label htmlFor={`o-${p}`}>Sort order</label><input id={`o-${p}`} name="sortOrder" inputMode="numeric" defaultValue={c?.sortOrder ?? 0} /></div>
        <div className="s-field"><label htmlFor={`a-${p}`}>Visible</label><select id={`a-${p}`} name="active" defaultValue={c && !c.active ? "off" : "on"}><option value="on">Yes</option><option value="off">No (hidden)</option></select></div>
      </div>
      <div><button className="p-btn p-btn--line" type="submit">{c ? "Save" : "Add category"}</button></div>
    </ActionForm>
  );
}
