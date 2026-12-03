"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { CATEGORIES, ORIGINS, photosOf, rs, type Origin, type Product } from "@/store/data";
import { useStore } from "@/store/state";
import { fmtBytes, getPhoto, preparePhoto, previewFrom, putPhotos, replacePhotos, resLabel, type PhotoInfo } from "@/store/photos";

type F = { name: string; category: string; origin: Origin; cost: string; price: string; stock: string; blurb: string };
const EMPTY: F = { name: "", category: "", origin: "local", cost: "", price: "", stock: "10", blurb: "" };

const MAX_BYTES = 80 * 1048576; // 80 MB per photo: room for 5K-8K JPEG, PNG and WebP files
const MAX_PHOTOS = 10;
type Pick = { id: string; file: Blob; info: PhotoInfo; display: Blob; preview: string };
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Placeholder tile with the product's first letter, used when no photo is chosen. */
const letterTile = (name: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#e9e4d8"/><text x="300" y="300" dy=".35em" text-anchor="middle" font-family="Poppins, Arial, sans-serif" font-size="260" font-weight="600" fill="#0b1638">${(name.trim()[0] || "?").toUpperCase().replace(/[<&>]/g, "")}</text></svg>`)}`;

/** Add a new product, or edit one of the seller's own products (editing = that product). */
export default function ProductForm({ open, editing, onClose }: { open: boolean; editing?: Product | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { addOwn, updateOwn } = useStore();
  const [f, setF] = useState<F>(EMPTY);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [busy, setBusy] = useState<"" | "loading" | "reading" | "saving">("");
  const [photosDirty, setPhotosDirty] = useState(false);
  const urls = useRef<string[]>([]);
  const [reading, setReading] = useState({ done: 0, total: 0 });
  const [photoErr, setPhotoErr] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof F, string>>>({});

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Edit mode: fill the form and load the stored photos.
  useEffect(() => {
    if (!open || !editing) return;
    let live = true;
    setF({
      name: editing.name, category: editing.category, origin: editing.origin,
      cost: String(editing.smart), price: String(editing.price), stock: String(editing.stock), blurb: editing.blurb,
    });
    const list = photosOf(editing);
    if (!list.length) return;
    setBusy("loading");
    Promise.all(list.map(async (g, i) => {
      const [original, display] = await Promise.all([getPhoto(editing.slug, "original", i), getPhoto(editing.slug, "display", i)]);
      if (!original || !display) return null;
      const u = URL.createObjectURL(display);
      urls.current.push(u);
      return { id: uid(), file: original, display, preview: u, info: { ...g, type: original.type } } as Pick;
    })).then((got) => {
      if (!live) return;
      const ok = got.filter((x): x is Pick => !!x);
      setPicks(ok);
      if (ok.length < list.length) setPhotoErr(`${list.length - ok.length} photo(s) could not be found in this browser.`);
    }).catch(() => live && setPhotoErr("The photos could not be loaded.")).finally(() => live && setBusy(""));
    return () => { live = false; };
  }, [open, editing]);

  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
    setErrors((er) => (er[k] ? { ...er, [k]: undefined } : er));
  };
  const cost = Number(f.cost), price = Number(f.price);
  const profit = cost > 0 && price > cost ? price - cost : 0;

  const reset = () => {
    setF(EMPTY); setPicks([]); setPhotoErr(""); setErrors({}); setBusy(""); setPhotosDirty(false);
    urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = [];
  };
  const close = () => { reset(); onClose(); };

  const onPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    const room = MAX_PHOTOS - picks.length;
    const notes: string[] = [];
    if (files.length > room) notes.push(`Only ${MAX_PHOTOS} photos per product, so ${files.length - room} ${files.length - room === 1 ? "was" : "were"} left out.`);
    const todo = files.slice(0, Math.max(0, room));
    setBusy("reading"); setPhotoErr(""); setReading({ done: 0, total: todo.length });
    const added: Pick[] = [];
    for (const file of todo) {
      if (!file.type.startsWith("image/")) notes.push(`${file.name} is not an image.`);
      else if (file.size > MAX_BYTES) notes.push(`${file.name} is ${fmtBytes(file.size)}; the limit is ${fmtBytes(MAX_BYTES)}.`);
      else {
        try { added.push({ id: uid(), file, ...(await preparePhoto(file)) }); }
        catch { notes.push(`${file.name} could not be read.`); }
      }
      setReading((r) => ({ ...r, done: r.done + 1 }));
    }
    setPicks((p) => [...p, ...added]);
    if (added.length) setPhotosDirty(true);
    setPhotoErr(notes.join(" "));
    setBusy("");
  };
  const removePick = (id: string) => { setPicks((p) => p.filter((x) => x.id !== id)); setPhotosDirty(true); };
  const makeCover = (id: string) => { setPicks((p) => [...p.filter((x) => x.id === id), ...p.filter((x) => x.id !== id)]); setPhotosDirty(true); };
  const totalBytes = picks.reduce((s, x) => s + x.info.bytes, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: typeof errors = {};
    if (f.name.trim().length < 3) er.name = "Enter the product name.";
    if (!f.category) er.category = "Choose a category.";
    if (!(cost > 0)) er.cost = "Enter what one unit costs you.";
    if (!(price > 0)) er.price = "Enter your selling price.";
    else if (cost > 0 && price <= cost) er.price = "Selling price must be higher than your cost.";
    if (!(Number(f.stock) >= 0) || f.stock === "") er.stock = "Enter how many you have.";
    setErrors(er);
    if (Object.keys(er).length) {
      ref.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    const name = f.name.trim();
    const slug = editing?.slug ?? `own-${Date.now().toString(36)}`;
    const cover = picks[0];
    const list = picks.map((x) => ({ original: x.file, display: x.display }));
    if (editing ? photosDirty : picks.length) {
      setBusy("saving");
      try { await (editing ? replacePhotos(slug, list) : putPhotos(slug, list)); }
      catch {
        setBusy("");
        setPhotoErr("Not enough browser storage to keep these photos. Remove some photos, delete a product or free up disk space, then try again.");
        return;
      }
    }
    let preview: string | undefined = cover?.preview;
    if (cover && preview && !preview.startsWith("data:")) preview = await previewFrom(cover.display).catch(() => editing?.photo);
    const p: Product = {
      slug,
      name,
      category: f.category,
      origin: f.origin,
      price: Math.round(price),
      smart: Math.round(cost),
      stock: Math.round(Number(f.stock)),
      tint: "#e9e4d8",
      img: "",
      ratio: cover ? cover.info.w / cover.info.h : 1,
      blurb: f.blurb.trim(),
      details: [],
      own: true,
      photo: preview ?? letterTile(name),
      hd: cover ? { w: cover.info.w, h: cover.info.h, bytes: cover.info.bytes } : undefined,
      gallery: picks.length ? picks.map((x) => ({ w: x.info.w, h: x.info.h, bytes: x.info.bytes })) : undefined,
    };
    if (editing) updateOwn(p); else addOwn(p);
    close();
  };

  const field = (k: keyof F, label: string, input: React.ReactNode) => (
    <div className="s-field">
      <label htmlFor={`ap-${k}`}>{label}</label>
      {input}
      {errors[k] && <span id={`ap-${k}-e`} className="s-field__err">{errors[k]}</span>}
    </div>
  );
  const aria = (k: keyof F) => ({ id: `ap-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `ap-${k}-e` : undefined });

  return (
    <dialog ref={ref} className="d-dialog" onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }} aria-labelledby="ap-title">
      <form className="d-dialog__in" noValidate onSubmit={submit}>
        <div className="s-drawer__head">
          <div>
            <p className="s-label">Your own product</p>
            <h2 id="ap-title" style={{ fontWeight: 600 }}>{editing ? "Edit product" : "Add new product"}</h2>
          </div>
          <button className="s-iconbtn" type="button" onClick={close} aria-label="Close"><Icon id="arrowLeft" size={18} /></button>
        </div>

        <div className="d-dialog__body" style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <fieldset className="ap-photos">
            <legend>Photos <span>(optional, up to {MAX_PHOTOS})</span></legend>
            {picks.length > 0 && (
              <ol className="ap-grid">
                {picks.map((x, i) => (
                  <li key={x.id} className="ap-tile">
                    <img src={x.preview} alt={`Photo ${i + 1}${i === 0 ? " (cover)" : ""}`} width={160} height={160} />
                    {i === 0 ? <span className="ap-tile__cover">Cover</span> : (
                      <button type="button" className="ap-tile__make" onClick={() => makeCover(x.id)} aria-label={`Make photo ${i + 1} the cover`}>Make cover</button>
                    )}
                    <span className="ap-tile__res">{resLabel(x.info.w, x.info.h) || `${x.info.w}×${x.info.h}`}</span>
                    <button type="button" className="ap-tile__rm" onClick={() => removePick(x.id)} aria-label={`Remove photo ${i + 1}`}><Icon id="close" size={14} /></button>
                  </li>
                ))}
              </ol>
            )}
            <div className="ap-photos__row">
              {picks.length < MAX_PHOTOS && (
                <>
                  <label className="s-btn s-btn--line s-btn--sm" htmlFor="ap-file">
                    <Icon id="plus" size={15} /> {busy === "loading" ? "Loading photos…" : busy === "reading" ? `Reading ${Math.min(reading.done + 1, reading.total)} of ${reading.total}…` : picks.length ? "Add more photos" : "Add photos"}
                  </label>
                  <input id="ap-file" className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={onPhotos} disabled={!!busy} />
                </>
              )}
              <p className="ap-res" aria-live="polite">
                {picks.length
                  ? <><span className="mono">{picks.length} of {MAX_PHOTOS} · {fmtBytes(totalBytes)}</span><span>Full quality kept</span></>
                  : <>Choose several at once. 5K and larger, up to {fmtBytes(MAX_BYTES)} each.</>}
              </p>
            </div>
            {photoErr && <p className="s-field__err" role="alert">{photoErr}</p>}
          </fieldset>

          {field("name", "Product name", <input {...aria("name")} value={f.name} onChange={set("name")} placeholder="e.g. Handwoven Reed Basket" maxLength={80} />)}

          <div className="s-row2">
            {field("category", "Category", (
              <select {...aria("category")} value={f.category} onChange={set("category")}>
                <option value="">Choose…</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            ))}
            {field("origin", "Origin", (
              <select {...aria("origin")} value={f.origin} onChange={set("origin")}>
                {(Object.keys(ORIGINS) as Origin[]).map((o) => <option key={o} value={o}>{ORIGINS[o].label}</option>)}
              </select>
            ))}
          </div>

          <div className="s-row2">
            {field("cost", "Your cost (Rs)", <input {...aria("cost")} inputMode="numeric" value={f.cost} onChange={set("cost")} placeholder="1500" />)}
            {field("price", "Selling price (Rs)", <input {...aria("price")} inputMode="numeric" value={f.price} onChange={set("price")} placeholder="2400" />)}
          </div>

          <div className="ap-profit" aria-live="polite">
            <span className="s-label">Your profit per sale</span>
            <b>{profit ? `${rs(profit)} · ${Math.round((profit / price) * 100)}%` : "—"}</b>
          </div>

          {field("stock", "Stock", <input {...aria("stock")} inputMode="numeric" value={f.stock} onChange={set("stock")} />)}
          {field("blurb", "Short description (optional)", <textarea id="ap-blurb" value={f.blurb} onChange={set("blurb")} maxLength={200} placeholder="What it is, size, material…" />)}

          <div className="s-note"><Icon id="shield" size={18} /><span><b>Preview:</b> the product and its full-size photos are saved in this browser only. Nothing is uploaded.</span></div>
        </div>

        <div className="s-sum" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".6rem" }}>
          <button className="s-btn s-btn--line s-btn--sm" type="button" onClick={close}>Cancel</button>
          <button className="s-btn s-btn--ink s-btn--sm" type="submit" disabled={!!busy}>
            <Icon id={editing ? "check" : "plus"} size={15} /> {busy === "saving" ? "Saving photos…" : editing ? "Save changes" : "Add to my shop"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
