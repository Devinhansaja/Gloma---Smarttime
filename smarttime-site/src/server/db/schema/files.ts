/**
 * Stored files (photos, logos, verification documents) when STORAGE_DRIVER=database.
 * Used on hosts without a lasting disk (Vercel). Rows are private: they are only served by the /media routes after the
 * same access checks as with disk storage. Keys follow the storage key format (e.g. products/<uuid>.webp).
 */
import { sql } from "drizzle-orm";
import { check, customType, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

export const storedFiles = pgTable("stored_files", {
  key: text("key").primaryKey(),
  content: bytea("content").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (t) => [
  check("stored_files_key_format", sql`${t.key} ~ '^[a-z0-9-]+(/[a-z0-9-]+)*[.][a-z0-9]+$'`),
  check("stored_files_bytes", sql`${t.bytes} = octet_length(${t.content})`),
]);
