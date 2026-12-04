/**
 * File storage and upload checks.
 * Storage: local disk under STORAGE_DIR (default .data/uploads). An S3-compatible adapter is needed for
 * production hosting and waits for credentials; it only has to implement the same three functions.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp, { type Metadata } from "sharp";

const ROOT = () => path.resolve(process.cwd(), process.env.STORAGE_DIR ?? ".data/uploads");
const SAFE_KEY = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.[a-z0-9]+$/;

function resolveKey(key: string) {
  if (!SAFE_KEY.test(key)) throw new Error("Invalid storage key");
  return path.join(ROOT(), ...key.split("/"));
}

export const storage = {
  async put(key: string, data: Buffer) {
    const file = resolveKey(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, data, { flag: "wx" }); // never overwrite
  },
  async get(key: string): Promise<Buffer | null> {
    try { return await fs.readFile(resolveKey(key)); } catch { return null; }
  },
  async remove(key: string) {
    await fs.rm(resolveKey(key), { force: true });
  },
};

export const newKey = (folder: "products" | "documents", ext: string) => `${folder}/${randomUUID()}.${ext}`;

// ---------------------------------------------------------------- product images

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 2400;

export type ProcessedImage = { data: Buffer; width: number; height: number; contentType: "image/webp" };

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
  return { data, width: info.width, height: info.height, contentType: "image/webp" };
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
