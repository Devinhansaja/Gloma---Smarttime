import Link from "next/link";
import { supplierContext } from "@/server/auth/current";
import { importCsvAction } from "@/server/catalog/actions";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "@/server/catalog/import";
import { listCategories } from "@/server/catalog/service";
import { ActionForm, FieldError, ResultList } from "@/components/admin/ActionForm";
import { PageHead } from "@/components/admin/ui";

export const metadata = { title: "Import products" };

export default async function ImportPage() {
  const { org, db } = await supplierContext();
  const cats = await listCategories(db, { activeOnly: true });
  return (
    <>
      <PageHead kicker="Products" title="Import from CSV" lead={<>Add many products at once. Rows with the same <code>product_name</code> become variants of one product. Everything is checked first: if any row has a problem, nothing is imported.</>}
        actions={<><a className="p-btn p-btn--line" href="/supplier/products/import/template" download>Download template</a><Link className="p-btn p-btn--line" href="/supplier/products">Back to products</Link></>} />
      <div className="p-grid">
        <section className="p-card">
          <h2>Upload</h2>
          <ActionForm action={importCsvAction} reset>
            <input type="hidden" name="organizationId" value={org.id} />
            <div className="s-field">
              <label htmlFor="csv-file">CSV file (UTF-8, up to 2 MB and {MAX_IMPORT_ROWS.toLocaleString()} rows)</label>
              <input id="csv-file" name="file" type="file" accept=".csv,text/csv" />
              <FieldError name="file" />
            </div>
            <div><button className="p-btn" type="submit">Check and import</button></div>
            <ResultList />
          </ActionForm>
        </section>
        <aside className="p-card">
          <h2>Columns</h2>
          <dl className="p-dl" style={{ gridTemplateColumns: "9.5rem minmax(0,1fr)" }}>
            {IMPORT_COLUMNS.map((c) => <div key={c} style={{ display: "contents" }}><dt className="mono">{c}</dt><dd>{{
              product_name: "Required. 3–160 characters.", category: "Category web address (below).", description: "Shown to sellers.", brand: "Optional.",
              sku: "Required. Unique within your products.", option: "e.g. Black / Large.", cost_price: "Required. Your price in rupees, e.g. 1250 or 1250.50.", recommended_price: "Optional. Suggested retail price.", min_price: "Optional. Lowest price resellers may charge.",
              weight_grams: "Whole grams, for delivery.", warehouse_code: "One of your warehouse codes.", opening_stock: "Whole number; needs warehouse_code.",
            }[c]}</dd></div>)}
          </dl>
          <h2 style={{ marginTop: "1.2rem" }}>Category web addresses</h2>
          <p className="mono" style={{ fontSize: ".82rem", lineHeight: 1.7 }}>{cats.map((c) => c.slug).join(" · ") || "No categories yet."}</p>
        </aside>
      </div>
    </>
  );
}
