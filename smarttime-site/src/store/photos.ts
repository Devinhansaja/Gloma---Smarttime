"use client";

/**
 * Full-resolution photos for seller-added products, kept in this browser's IndexedDB.
 * localStorage is limited to ~5 MB, so it only holds a small preview; the original file
 * (5K and larger) and a 2000 px display copy live here. Nothing is uploaded.
 */

const DB = "st-photos", STORE = "photos";
export type PhotoKind = "original" | "display";
export type PhotoInfo = { w: number; h: number; bytes: number; type: string };

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { dbp = null; reject(r.error); };
    });
  }
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

/** Photo 0 (the cover) keeps the original key format; extra photos add their index. */
const key = (slug: string, i: number, kind: PhotoKind) => (i === 0 ? `${slug}:${kind}` : `${slug}:${i}:${kind}`);

/** Save all of a product's photos in one transaction: either every photo is kept or none is. */
export const putPhotos = (slug: string, list: { original: Blob; display: Blob }[]) =>
  tx("readwrite", (s) => { list.forEach((ph, i) => { s.put(ph.original, key(slug, i, "original")); s.put(ph.display, key(slug, i, "display")); }); });

export const getPhoto = (slug: string, kind: PhotoKind, i = 0) =>
  tx<Blob>("readonly", (s) => s.get(key(slug, i, kind))).then((b) => (b instanceof Blob ? b : undefined));

/** Swap a product's photos for a new list in one transaction (used when editing). */
export const replacePhotos = (slug: string, list: { original: Blob; display: Blob }[]) =>
  tx("readwrite", (s) => {
    s.delete(IDBKeyRange.bound(`${slug}:`, `${slug}:￿`));
    list.forEach((ph, i) => { s.put(ph.original, key(slug, i, "original")); s.put(ph.display, key(slug, i, "display")); });
  });

/** Remove every stored photo of a product. */
export const deletePhotos = (slug: string) =>
  tx("readwrite", (s) => { s.delete(IDBKeyRange.bound(`${slug}:`, `${slug}:\uffff`)); }).catch(() => undefined);

/** Decode a chosen file and make: a 2000 px display copy (WebP) and a 320 px square preview (data URL). */
export async function preparePhoto(file: File): Promise<{ info: PhotoInfo; display: Blob; preview: string }> {
  const bmp = await createImageBitmap(file);
  const info = { w: bmp.width, h: bmp.height, bytes: file.size, type: file.type };

  const D = 2000, k = Math.min(1, D / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const display = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/webp", 0.86));

  const preview = squarePreview(bmp);
  bmp.close();
  return { info, display, preview };
}

function squarePreview(bmp: ImageBitmap) {
  const P = 320, s = document.createElement("canvas");
  s.width = P; s.height = P;
  const q = Math.max(P / bmp.width, P / bmp.height), w = bmp.width * q, h = bmp.height * q;
  const g = s.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (P - w) / 2, (P - h) / 2, w, h);
  return s.toDataURL("image/jpeg", 0.78);
}

/** 320 px square preview (data URL) from an already stored display copy. */
export async function previewFrom(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const out = squarePreview(bmp);
  bmp.close();
  return out;
}

export const fmtBytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const resLabel = (w: number, h: number) => {
  const m = Math.max(w, h);
  return m >= 7680 ? "8K" : m >= 5120 ? "5K" : m >= 3840 ? "4K" : m >= 2560 ? "2.5K" : m >= 1920 ? "Full HD" : "";
};
