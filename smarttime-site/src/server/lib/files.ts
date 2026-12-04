/**
 * File storage and upload checks.
 * Storage drivers (STORAGE_DRIVER):
 * - `disk` (default): local disk under STORAGE_DIR (default .data/uploads). For development and hosts with a lasting disk.
 * - `database`: the `stored_files` table. For hosts whose disk is temporary (Vercel). Files stay private; the /media
 *   routes serve them after their access checks. Fine for a catalogue's photos; an S3-compatible driver can replace it
 *   later (it only has to implement put / get / remove).
 * Both refuse to overwrite a key.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp, { type Metadata } from "sharp";
import type { Db } from "../db/open";
import { storedFiles } from "../db/schema/files";

const ROOT = () => path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_DIR ?? ".data/uploads");
const SAFE_KEY = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.[a-z0-9]+$/;

function resolveKey(key: string) {
  if (!SAFE_KEY.test(key)) throw new Error("Invalid storage key");
  return path.join(/*turbopackIgnore: true*/ ROOT(), ...key.split("/"));
}

type Driver = { put(key: string, data: Buffer): Promise<void>; get(key: string): Promise<Buffer | null>; remove(key: string): Promise<void> };

const disk: Driver = {
  async put(key, data) {
    const file = resolveKey(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, data, { flag: "wx" }); // never overwrite
  },
  async get(key) {
    try { return await fs.readFile(resolveKey(key)); } catch { return null; }
  },
  async remove(key) {
    await fs.rm(resolveKey(key), { force: true });
  },
};

// The app's database is opened lazily (scripts pass theirs with useDatabaseStorage, since the app client is server-only).
let storageDb: (() => Promise<Db>) | null = null;
/** Scripts: store files in this database (sets the database driver). */
export function useDatabaseStorage(db: Db) { storageDb = () => Promise.resolve(db); process.env.STORAGE_DRIVER = "database"; }
async function sdb(): Promise<Db> {
  if (!storageDb) { const m = await import("../db/client"); storageDb = m.getDb; }
  return storageDb();
}

const database: Driver = {
  async put(key, data) {
    if (!SAFE_KEY.test(key)) throw new Error("Invalid storage key");
    await (await sdb()).insert(storedFiles).values({ key, content: data, bytes: data.length }); // a repeated key fails
  },
  async get(key) {
    if (!SAFE_KEY.test(key)) return null;
    const [f] = await (await sdb()).select({ content: storedFiles.content }).from(storedFiles).where(eq(storedFiles.key, key));
    return f?.content ?? null;
  },
  async remove(key) {
    if (!SAFE_KEY.test(key)) return;
    await (await sdb()).delete(storedFiles).where(eq(storedFiles.key, key));
  },
};

const driver = (): Driver => (process.env.STORAGE_DRIVER === "database" ? database : disk);

export const storage: Driver = {
  put: (key, data) => driver().put(key, data),
  get: (key) => driver().get(key),
  remove: (key) => driver().remove(key),
};

export const newKey = (folder: "products" | "documents" | "shops", ext: string) => `${folder}/${randomUUID()}.${ext}`;

/** Key of a resized copy of a stored image, e.g. products/abc.webp → products/abc-w600.webp. */
export const derivativeKey = (key: string, width: number) => key.replace(/\.[a-z0-9]+$/, `-w${width}.webp`);

/**
 * A resized WebP copy of a stored image, made on first request and kept next to the original.
 * Only the widths listed here can be requested, so callers can't fill the disk with arbitrary sizes.
 */
export const DERIVATIVE_WIDTHS = [600, 1200] as const;
export async function derivative(key: string, width: (typeof DERIVATIVE_WIDTHS)[number]): Promise<Buffer | null> {
  const dKey = derivativeKey(key, width);
  const cached = await storage.get(dKey);
  if (cached) return cached;
  const original = await storage.get(key);
  if (!original) return null;
  const data = await sharp(original).resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  try { await storage.put(dKey, data); } catch { /* another request wrote it first */ }
  return data;
}

// ---------------------------------------------------------------- product images

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 2400;

export type ProcessedImage = { data: Buffer; width: number; height: number; contentType: "image/webp"; tint: string };

/** A light backdrop colour from the photo's dominant colour (mixed with white so dark photos still get a pale card). */
async function tintOf(img: Buffer) {
  const { dominant } = await sharp(img).stats();
  const mix = (c: number) => Math.round(c * 0.45 + 255 * 0.55).toString(16).padStart(2, "0");
  return `#${mix(dominant.r)}${mix(dominant.g)}${mix(dominant.b)}`;
}

/**
 * Accepts JPEG, PNG, WebP or AVIF; rejects anything else by decoding it (not by trusting the file name or type).
 * Re-encodes to WebP (max 2400 px edge), applies the camera rotation and drops all metadata such as GPS location.
 */
export async function processProductImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length > MAX_IMAGE_BYTES) throw new UploadError("Photos can be up to 15 MB.");
  let meta: Metadata;
  try { meta = await sharp(input, { limitInputPixels: 80_000_000 }).metadata(); }
  catch { throw new UploadError("That file is not a photo we can read. Use JPG, PNG or WebP."); }
  if (!meta.format || !["jpeg", "png", "webp", "heif"].includes(meta.format) || (meta.format === "heif" && meta.compression !== "av1")) {
    throw new UploadError("Use a JPG, PNG or WebP photo.");
  }
  if ((meta.width ?? 0) < 400 || (meta.height ?? 0) < 400) throw new UploadError("Photos must be at least 400 × 400 pixels.");
  const { data, info } = await sharp(input, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, contentType: "image/webp", tint: await tintOf(data) };
}

/** Shop logo or cover: same checks as product photos, smaller limits. Logos are made square. */
export async function processShopImage(input: Buffer, kind: "logo" | "cover"): Promise<ProcessedImage> {
  if (input.length > MAX_IMAGE_BYTES) throw new UploadError("Images can be up to 15 MB.");
  let meta: Metadata;
  try { meta = await sharp(input, { limitInputPixels: 80_000_000 }).metadata(); }
  catch { throw new UploadError("That file is not an image we can read. Use JPG, PNG or WebP."); }
  if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) throw new UploadError("Use a JPG, PNG or WebP image.");
  const min = kind === "logo" ? 200 : 1000;
  if ((meta.width ?? 0) < min || (kind === "logo" && (meta.height ?? 0) < min) || (kind === "cover" && (meta.height ?? 0) < 300)) {
    throw new UploadError(kind === "logo" ? "The logo must be at least 200 × 200 pixels." : "The cover image must be at least 1000 × 300 pixels.");
  }
  const pipeline = sharp(input, { limitInputPixels: 80_000_000 }).rotate();
  const { data, info } = await (kind === "logo"
    ? pipeline.resize({ width: 512, height: 512, fit: "cover" })
    : pipeline.resize({ width: 2400, height: 800, fit: "cover", withoutEnlargement: true })
  ).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, contentType: "image/webp", tint: await tintOf(data) };
}

// ---------------------------------------------------------------- verification documents

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const SIGNATURES: { type: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { type: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
];

/** Identifies a document by its first bytes. PDF, JPG or PNG only. */
export function sniffDocument(data: Buffer): { type: string; ext: string } {
  if (data.length === 0) throw new UploadError("The file is empty.");
  if (data.length > MAX_DOCUMENT_BYTES) throw new UploadError("Documents can be up to 10 MB.");
  const hit = SIGNATURES.find((s) => s.test(data));
  if (!hit) throw new UploadError("Upload a PDF, JPG or PNG file.");
  return { type: hit.type, ext: hit.ext };
}

export const safeFileName = (name: string) => (name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "document");

/** An upload problem the user can fix; its message is safe to show. */
export class UploadError extends Error {
  constructor(message: string) { super(message); this.name = "UploadError"; }
}
