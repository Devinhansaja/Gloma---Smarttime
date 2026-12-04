"use client";

import { useState } from "react";
import { ActionForm, FieldError } from "./ActionForm";
import { createProductAction, updateProductAction } from "@/server/catalog/actions";

type V = { id?: string; sku: string; optionLabel: string; cost: string; weightGrams: string; recommended: string; minPrice: string; active: boolean };
const BLANK: V = { sku: "", optionLabel: "", cost: "", weightGrams: "", recommended: "", minPrice: "", active: true };
const opt = <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span>;
type Cat = { id: string; name: string; parentName?: string | null };

/** Product details and variants (SKU, option, supplier price, weight). Prices are typed in rupees and stored as cents. */
export default function ProductEditor({ organizationId, product, categories, locked }: {
  organizationId: string;
  product?: {
    id: string; name: string; description: string; brand: string | null; categoryId: string | null; variants: V[];
    origin: string | null; warranty: string | null; returnPolicy: string | null; dispatchDays: number | null;
  };
  categories: Cat[];
  locked?: boolean;
}) {
  const [vs, setVs] = useState<V[]>(product?.variants.length ? product.variants : [BLANK]);
  const set = (i: number, patch: Partial<V>) => setVs((a) => a.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  return (
    <ActionForm action={product ? updateProductAction : createProductAction} success="Saved.">
      <input type="hidden" name="organizationId" value={organizationId} />
      {product && <input type="hidden" name="productId" value={product.id} />}
      <input type="hidden" name="variants" value={JSON.stringify(vs.map((v) => ({ ...v, id: v.id || undefined })))} />
      <fieldset disabled={locked} style={{ display: "contents" }}>
        <div className="s-field"><label htmlFor="pe-name">Product name</label><input id="pe-name" name="name" defaultValue={product?.name} maxLength={160} /><FieldError name="name" /></div>
        <div className="p-row">
          <div className="s-field">
            <label htmlFor="pe-cat">Category</label>
            <select id="pe-cat" name="categoryId" defaultValue={product?.categoryId ?? ""}>
              <option value="">Choose…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.parentName ? `${c.parentName} › ` : ""}{c.name}</option>)}
            </select>
            <FieldError name="categoryId" />
          </div>
          <div className="s-field"><label htmlFor="pe-brand">Brand {opt}</label><input id="pe-brand" name="brand" defaultValue={product?.brand ?? ""} maxLength={80} /></div>
        </div>
        <div className="p-row">
          <div className="s-field">
            <label htmlFor="pe-origin">Origin {opt}</label>
            <select id="pe-origin" name="origin" defaultValue={product?.origin ?? ""}>
              <option value="">Not stated</option><option value="imported">Imported</option><option value="local">Locally made</option><option value="branded">Branded</option>
            </select>
          </div>
          <div className="s-field"><label htmlFor="pe-dispatch">Dispatch time (working days) {opt}</label><input id="pe-dispatch" name="dispatchDays" inputMode="numeric" defaultValue={product?.dispatchDays ?? ""} placeholder="e.g. 1" /><FieldError name="dispatchDays" /></div>
        </div>
        <div className="p-row">
          <div className="s-field"><label htmlFor="pe-warranty">Warranty {opt}</label><input id="pe-warranty" name="warranty" defaultValue={product?.warranty ?? ""} maxLength={200} placeholder="e.g. 6 months supplier warranty" /></div>
          <div className="s-field"><label htmlFor="pe-returns">Return conditions {opt}</label><input id="pe-returns" name="returnPolicy" defaultValue={product?.returnPolicy ?? ""} maxLength={1000} placeholder="e.g. Unused, in original box, within 7 days" /></div>
        </div>
        <div className="s-field">
          <label htmlFor="pe-desc">Description</label>
          <textarea id="pe-desc" name="description" rows={5} defaultValue={product?.description} maxLength={5000} />
          <span className="s-field__hint">What it is, size, material, what is in the box. At least 20 characters before review.</span>
          <FieldError name="description" />
        </div>
        <div>
          <p className="s-label" style={{ marginBottom: ".5rem" }}>Variants · your supplier price per unit</p>
          <p className="s-field__hint" style={{ marginBottom: ".6rem" }}>Suggested retail price is what Smarttime&apos;s own shop charges. Lowest allowed price stops resellers going below it. Both are optional.</p>
          <div className="p-variants">
            {vs.map((v, i) => (
              <div key={v.id ?? `n${i}`} className="p-variant" data-off={!v.active}>
                <div className="s-field"><label htmlFor={`v-sku-${i}`}>SKU</label><input id={`v-sku-${i}`} value={v.sku} onChange={(e) => set(i, { sku: e.target.value })} className="mono" spellCheck={false} /></div>
                <div className="s-field"><label htmlFor={`v-opt-${i}`}>Option</label><input id={`v-opt-${i}`} value={v.optionLabel} placeholder="e.g. Black / Large" onChange={(e) => set(i, { optionLabel: e.target.value })} /></div>
                <div className="s-field"><label htmlFor={`v-cost-${i}`}>Price (Rs)</label><input id={`v-cost-${i}`} value={v.cost} inputMode="decimal" placeholder="1250.00" onChange={(e) => set(i, { cost: e.target.value })} /></div>
                <div className="s-field"><label htmlFor={`v-w-${i}`}>Weight (g)</label><input id={`v-w-${i}`} value={v.weightGrams} inputMode="numeric" onChange={(e) => set(i, { weightGrams: e.target.value })} /></div>
                <div className="s-field"><label htmlFor={`v-rrp-${i}`}>Suggested retail (Rs)</label><input id={`v-rrp-${i}`} value={v.recommended} inputMode="decimal" onChange={(e) => set(i, { recommended: e.target.value })} /></div>
                <div className="s-field"><label htmlFor={`v-min-${i}`}>Lowest allowed (Rs)</label><input id={`v-min-${i}`} value={v.minPrice} inputMode="decimal" onChange={(e) => set(i, { minPrice: e.target.value })} /></div>
                <div>
                  {v.id
                    ? <button type="button" className="p-btn p-btn--line p-btn--sm" onClick={() => set(i, { active: !v.active })}>{v.active ? "Turn off" : "Turn on"}</button>
                    : <button type="button" className="p-btn p-btn--line p-btn--sm" onClick={() => setVs((a) => a.filter((_, j) => j !== i))} disabled={vs.length === 1}>Remove</button>}
                </div>
              </div>
            ))}
          </div>
          <FieldError name="variants" />
          <button type="button" className="p-btn p-btn--line p-btn--sm" style={{ marginTop: ".6rem" }} onClick={() => setVs((a) => [...a, BLANK])} disabled={vs.length >= 100}>+ Add variant</button>
        </div>
        <div><button className="p-btn" type="submit">{product ? "Save changes" : "Create draft"}</button></div>
      </fieldset>
    </ActionForm>
  );
}
