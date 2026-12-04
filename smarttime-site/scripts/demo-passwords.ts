/**
 * Lets you sign in as the demo supplier and demo seller made by scripts/seed-demo.ts.
 *   npx tsx --env-file=.env.production.local scripts/demo-passwords.ts
 *
 * - Gives supplier@demo.smarttime.invalid and seller@demo.smarttime.invalid a random 24-character password each.
 * - The passwords are written ONLY to .demo-passwords.local (git-ignored), never printed.
 * - Only touches those two demo accounts. Refuses if the file already exists, so passwords are never replaced by accident:
 *   delete the file first to issue new ones (the old ones stop working).
 * - Their .invalid emails can never receive mail, so "Forgot password" cannot reach them: keep the file somewhere safe.
 * - Audited as admin.demo_password.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import { auditLogs, sessions, users } from "../src/server/db/schema";
import { hashPassword } from "../src/server/lib/crypto";
import { passwordSchema } from "../src/server/auth/validation";

const OUT = path.resolve(__dirname, "..", ".demo-passwords.local");
const ACCOUNTS = [
  { email: "supplier@demo.smarttime.invalid", name: "Demo Supplier", what: "Supplier portal (/supplier)" },
  { email: "seller@demo.smarttime.invalid", name: "Demo Seller", what: "Seller hub (/seller), shop /s/demo-shop" },
];

function strongPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*-_=+?"];
  const all = sets.join("");
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < 24) chars.push(all[randomBytes(1)[0] % all.length]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url?.startsWith("postgres")) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL to a PostgreSQL database (see .env.production.local).");
  if (fs.existsSync(OUT)) throw new Error(`${path.basename(OUT)} already exists. Use it, or delete it to issue new passwords.`);

  const { db, close } = await openDatabase(url, { migrate: false });
  try {
    const lines = ["# Demo sign-ins for the hosted site. Private: git-ignored. Sample accounts only.", ""];
    const now = new Date();
    for (const a of ACCOUNTS) {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, a.email));
      if (!u) throw new Error(`${a.email} not found. Run scripts/seed-demo.ts first.`);
      const password = strongPassword();
      passwordSchema.parse(password);
      await db.transaction(async (tx) => {
        await tx.update(users).set({ passwordHash: await hashPassword(password), fullName: a.name, updatedAt: now }).where(eq(users.id, u.id));
        await tx.delete(sessions).where(eq(sessions.userId, u.id)); // any earlier sign-ins end
        await tx.insert(auditLogs).values({ action: "admin.demo_password", actorUserId: null, targetType: "user", targetId: u.id, metadata: { via: "scripts/demo-passwords.ts" } });
      });
      lines.push(`${a.what}`, `  Email:    ${a.email}`, `  Password: ${password}`, "");
    }
    fs.writeFileSync(OUT, lines.join("\n"), { mode: 0o600 });
    console.log(`Passwords set for ${ACCOUNTS.length} demo accounts. Saved to ${path.basename(OUT)} (not shown).`);
  } finally {
    await close();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
