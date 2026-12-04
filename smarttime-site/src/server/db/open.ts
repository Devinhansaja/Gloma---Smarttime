import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Opens the database named by a URL. No Next.js imports, so scripts and tests can use it too.
 * - `pglite:<dir>` or `pglite:memory`: embedded PostgreSQL (PGlite) for development and tests; migrations run on open.
 * - `postgres://…`: a PostgreSQL 15+ server; run `npm run db:migrate` when deploying (or pass { migrate: true }).
 * Both expose the same Drizzle API; the PGlite handle is typed as the node-postgres one.
 */
export type Db = NodePgDatabase<typeof schema>;
export const MIGRATIONS = path.join(process.cwd(), "drizzle");

export async function openDatabase(url: string, opts: { migrate?: boolean } = {}): Promise<{ db: Db; close: () => Promise<void> }> {
  if (url.startsWith("pglite:")) {
    const where = url.slice("pglite:".length);
    const memory = where === "memory" || where === "";
    const dir = memory ? "" : path.resolve(/*turbopackIgnore: true*/ process.cwd(), where);
    if (dir) fs.mkdirSync(path.dirname(dir), { recursive: true });
    const client = memory ? new PGlite() : new PGlite(dir);
    const db = drizzlePglite(client, { schema });
    if (opts.migrate !== false) await migratePglite(db, { migrationsFolder: MIGRATIONS });
    return { db: db as unknown as Db, close: () => client.close() };
  }
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
    const db = drizzlePg(pool, { schema });
    if (opts.migrate) await migratePg(db, { migrationsFolder: MIGRATIONS });
    return { db, close: () => pool.end() };
  }
  throw new Error("DATABASE_URL must start with pglite: or postgres://");
}
