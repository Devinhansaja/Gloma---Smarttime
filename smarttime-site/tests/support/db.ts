import { openDatabase } from "@/server/db/open";

/** A fresh, fully migrated in-memory PostgreSQL (PGlite) per test file. */
export async function testDb() {
  return openDatabase("pglite:memory");
}
