/**
 * Applies SQL migrations from ./drizzle to DATABASE_URL.
 *   npm run db:migrate
 * PGlite databases also migrate automatically when the app opens them.
 */
import { openDatabase } from "../src/server/db/open";

async function main() {
  const url = process.env.DATABASE_URL ?? "pglite:.data/dev-db";
  const { close } = await openDatabase(url, { migrate: true });
  await close();
  console.log(`Migrations applied to ${url.replace(/\/\/[^@]*@/, "//***@")}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
