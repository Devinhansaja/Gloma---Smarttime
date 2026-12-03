import "server-only";
import { openDatabase, type Db } from "./open";
import { databaseUrl, isProduction } from "../env";
import * as schema from "./schema";

export type { Db };
export { openDatabase };

type Holder = { db?: Db; ready?: Promise<Db>; close?: () => Promise<void> };
const g = globalThis as unknown as { __stDb?: Holder };
const holder: Holder = (g.__stDb ??= {});

export function getDb(): Promise<Db> {
  if (holder.db) return Promise.resolve(holder.db);
  if (!holder.ready) {
    const url = databaseUrl();
    if (isProduction() && url.startsWith("pglite:")) {
      throw new Error("PGlite is for development only. Set DATABASE_URL to a PostgreSQL server in production.");
    }
    holder.ready = openDatabase(url).then(({ db, close }) => { holder.db = db; holder.close = close; return db; });
    holder.ready.catch(() => { holder.ready = undefined; });
  }
  return holder.ready;
}

export { schema };
