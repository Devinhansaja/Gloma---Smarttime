/**
 * Applies SQL migrations from ./drizzle to the database.
 *   npm run db:migrate            DATABASE_URL, or the development PGlite database
 *   tsx scripts/db-migrate.ts --deploy
 *     Used by the Vercel build (`vercel-build`): migrates the hosted PostgreSQL before the new code goes live, and does
 *     nothing (with a note) when no PostgreSQL is configured, e.g. for preview builds without a database.
 * Prefers DATABASE_URL_UNPOOLED (a direct connection; Neon sets it) because migrations should not run through a pooler.
 * PGlite databases also migrate automatically when the app opens them.
 */
import { openDatabase } from "../src/server/db/open";

async function main() {
  const deploy = process.argv.includes("--deploy");
  const configured = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (deploy && !configured?.startsWith("postgres")) {
    console.log("db:migrate: no PostgreSQL configured for this build, skipping migrations.");
    return;
  }
  const url = configured ?? "pglite:.data/dev-db";
  const { close } = await openDatabase(url, { migrate: true });
  await close();
  console.log(`Migrations applied to ${url.replace(/\/\/[^@]*@/, "//***@")}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
