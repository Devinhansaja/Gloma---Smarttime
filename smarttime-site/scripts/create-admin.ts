/**
 * Creates the first Super Admin on a hosted database (e.g. the live Neon database).
 *   npx tsx --env-file=.env.production.local scripts/create-admin.ts <email> "<full name>"
 *
 * - Uses DATABASE_URL_UNPOOLED (or DATABASE_URL); refuses PGlite (use `npm run db:seed` for development).
 * - Refuses if the email already has an account: it never changes an existing user.
 * - The password is random (24 characters) and is written ONLY to .admin-password.local (git-ignored), never printed.
 *   Sign in with it, set up the authenticator app (required for Super Admin), then delete the file.
 * - The email is marked as verified, because no email provider is configured yet; use an inbox you control.
 * - Audited as admin.bootstrap.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import { auditLogs, userRoles, users } from "../src/server/db/schema";
import { hashPassword } from "../src/server/lib/crypto";
import { emailSchema, passwordSchema } from "../src/server/auth/validation";

const OUT = path.resolve(__dirname, "..", ".admin-password.local");

function strongPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*-_=+?"];
  const all = sets.join("");
  const chars = sets.map((s) => s[randomInt(s.length)]); // at least one of each
  while (chars.length < 24) chars.push(all[randomBytes(1)[0] % all.length]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

async function main() {
  const [rawEmail, ...nameParts] = process.argv.slice(2);
  const fullName = nameParts.join(" ").trim();
  const email = emailSchema.safeParse(rawEmail ?? "");
  if (!email.success || !fullName) throw new Error('Usage: create-admin.ts <email> "<full name>"');
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url?.startsWith("postgres")) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL to a PostgreSQL database (see .env.production.local).");
  if (fs.existsSync(OUT)) throw new Error(`${path.basename(OUT)} already exists. Use or delete it first; this script never overwrites it.`);

  const password = strongPassword();
  passwordSchema.parse(password);
  const { db, close } = await openDatabase(url, { migrate: true });
  try {
    const [found] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.data));
    if (found) throw new Error("An account with this email already exists. Nothing was changed.");
    const now = new Date();
    const id = await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({ email: email.data, fullName, passwordHash: await hashPassword(password), status: "active", emailVerifiedAt: now }).returning({ id: users.id });
      await tx.insert(userRoles).values({ userId: u.id, role: "super_admin" });
      await tx.insert(auditLogs).values({ action: "admin.bootstrap", actorUserId: null, targetType: "user", targetId: u.id, metadata: { role: "super_admin", via: "scripts/create-admin.ts" } });
      return u.id;
    });
    fs.writeFileSync(OUT, `# Super Admin for ${email.data}. Private: git-ignored. Delete this file after you have signed in and set up two-step.\n${password}\n`, { mode: 0o600 });
    console.log(`Super Admin created for ${email.data} (user ${id}). Password saved to ${path.basename(OUT)} (not shown).`);
  } finally {
    await close();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
