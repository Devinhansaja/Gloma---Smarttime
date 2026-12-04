import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { testDb } from "../support/db";
import type { Db } from "@/server/db/open";
import { derivative, derivativeKey, storage, useDatabaseStorage } from "@/server/lib/files";

let db: Db, close: () => Promise<void>;
beforeAll(async () => { ({ db, close } = await testDb()); useDatabaseStorage(db); });
afterAll(async () => { delete process.env.STORAGE_DRIVER; await close(); });

describe("database file storage (STORAGE_DRIVER=database)", () => {
  it("keeps, returns and removes files byte for byte", async () => {
    const data = Buffer.from([0, 1, 2, 250, 255, 10, 13]);
    await storage.put("documents/abc-1.pdf", data);
    expect(Buffer.compare((await storage.get("documents/abc-1.pdf"))!, data)).toBe(0);
    await storage.remove("documents/abc-1.pdf");
    expect(await storage.get("documents/abc-1.pdf")).toBeNull();
  });

  it("never overwrites a key and refuses unsafe keys", async () => {
    await storage.put("products/one.webp", Buffer.from("a"));
    await expect(storage.put("products/one.webp", Buffer.from("b"))).rejects.toThrow();
    expect((await storage.get("products/one.webp"))!.toString()).toBe("a");
    await expect(storage.put("../etc/passwd.txt", Buffer.from("x"))).rejects.toThrow("Invalid storage key");
    expect(await storage.get("products/../x.webp")).toBeNull();
    // and the table itself refuses a bad key or a wrong size
    await expect(db.execute(sql`insert into stored_files (key, content, bytes) values ('A/../b.txt', '\x00', 1)`)).rejects.toThrow();
    await expect(db.execute(sql`insert into stored_files (key, content, bytes) values ('products/x.txt', '\x00', 5)`)).rejects.toThrow();
  });

  it("makes a resized photo copy once and keeps it", async () => {
    const png = await sharp({ create: { width: 1000, height: 800, channels: 3, background: "#3366aa" } }).png().toBuffer();
    await storage.put("products/photo.webp", png);
    const small = await derivative("products/photo.webp", 600);
    expect((await sharp(small!).metadata()).width).toBe(600);
    expect(await storage.get(derivativeKey("products/photo.webp", 600))).not.toBeNull();
    expect(Buffer.compare((await derivative("products/photo.webp", 600))!, small!)).toBe(0);
  });
});
