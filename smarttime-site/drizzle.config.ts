import { defineConfig } from "drizzle-kit";

// Generates SQL migrations from src/server/db/schema into ./drizzle (no database connection needed).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});
