/**
 * End-to-end test of the Phase 1 account flows in a real browser (Playwright + a Chromium-based browser).
 *   npm run test:e2e
 * Starts its own Next.js dev server on port 3200 against a fresh PGlite database (.data/e2e-db), seeds the
 * development test accounts, runs every flow, prints a pass/fail table and exits non-zero on any failure.
 * Set BROWSER_PATH to a Chrome/Edge/Brave executable if the default below does not exist.
 */
const { chromium } = require("playwright-core");
const { spawn, execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const DB_DIR = path.join(ROOT, ".data", "e2e-db");
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const env = { ...process.env, DATABASE_URL: "pglite:.data/e2e-db", NEXT_PUBLIC_SITE_URL: BASE, NEXT_DIST_DIR: ".next-e2e" };

// RFC 6238 TOTP, same algorithm as the server, to act as the "authenticator app".
function totp(secretB32, t = Date.now()) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, val = 0; const out = [];
  for (const c of secretB32.replace(/\s/g, "")) { val = ((val << 5) | A.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac("sha1", Buffer.from(out)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1e6).toString().padStart(6, "0");
}

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ step: name, result: "PASS", ms: Date.now() - t }); }
  catch (e) { results.push({ step: name, result: "FAIL", ms: Date.now() - t, error: String(e.message).split("\n")[0].slice(0, 160) }); throw e; }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(`${BASE}/signin`); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Server did not start");
}

async function lastLinkFor(page, email) {
  await page.goto(`${BASE}/dev/outbox`);
  const article = page.locator("article", { hasText: `to ${email}` }).first();
  const href = await article.locator("a").first().getAttribute("href");
  expect(href, `no email for ${email}`);
  return href.replace(/^https?:\/\/[^/]+/, BASE);
}

(async () => {
  fs.rmSync(DB_DIR, { recursive: true, force: true });
  execFileSync(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), "scripts/seed-dev.ts"], { cwd: ROOT, env, stdio: "inherit" });
  const server = spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
  let failed = false;
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
  try {
    await waitForServer();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const email = `e2e-${Date.now()}@example.test`;
    const handle = `e2e-${Date.now().toString(36)}`;

    await step("Protected page redirects to sign-in", async () => {
      await page.goto(`${BASE}/seller/orders`);
      expect(page.url().includes("/signin?next=%2Fseller%2Forders"), page.url());
    });

    await step("Seller registration (3 steps) with live handle check", async () => {
      await page.goto(`${BASE}/create-shop`);
      await page.getByRole("button", { name: /continue/i }).first().click();
      expect(await page.getByText("Enter your name.").isVisible(), "step 1 validation missing");
      await page.fill("#cs-name", "E2E Seller");
      await page.fill("#cs-email", email);
      await page.fill("#cs-phone", "0700000000");
      await page.fill("#cs-pw", "e2e password 1");
      await page.getByRole("button", { name: /continue/i }).first().click();
      await page.fill("#cs-shop", "E2E Shop");
      await page.fill("#cs-handle", "test-shop"); // taken by the seed
      await page.getByText("That link is taken").waitFor({ timeout: 10000 });
      await page.fill("#cs-handle", handle);
      await page.getByText("This link is free.").waitFor({ timeout: 10000 });
      await page.selectOption("#cs-district", "Kandy");
      await page.getByRole("button", { name: /^continue$/i }).click(); // only the visible step counts
      await page.getByRole("button", { name: /create my shop/i }).click();
      await page.getByText("Please accept the reseller terms").waitFor({ timeout: 10000 });
      await page.check("input[name=acceptTerms]");
      await page.getByRole("button", { name: /create my shop/i }).click();
      await page.waitForURL(/\/verify-email\?sent=1/, { timeout: 20000 });
    });

    await step("Unverified account cannot sign in", async () => {
      await page.goto(`${BASE}/signin`);
      await page.fill("#si-email", email); await page.fill("#si-pw", "e2e password 1");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.getByText("Confirm your email first").waitFor({ timeout: 10000 });
    });

    await step("Email confirmation link (dev outbox) activates the account", async () => {
      await page.goto(await lastLinkFor(page, email));
      await page.getByRole("button", { name: /confirm my email/i }).click();
      await page.waitForURL(/\/signin\?verified=1/, { timeout: 15000 });
    });

    await step("Wrong password shows a generic error", async () => {
      await page.fill("#si-email", email); await page.fill("#si-pw", "not the password 9");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.getByText("don't match").waitFor({ timeout: 10000 });
    });

    await step("Seller signs in and sees their own account", async () => {
      await page.fill("#si-pw", "e2e password 1");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      expect(await page.getByText("Ayubowan, E2E.").isVisible(), "greeting missing");
      expect(await page.getByText(`/s/${handle}`).first().isVisible(), "shop link missing");
      const cookies = await ctx.cookies();
      const c = cookies.find((x) => x.name === "st_session");
      expect(c && c.httpOnly && c.sameSite === "Lax", "session cookie must be httpOnly + SameSite=Lax");
    });

    await step("Seller cannot open admin or supplier portals", async () => {
      await page.goto(`${BASE}/admin`); expect(new URL(page.url()).pathname === "/seller", page.url());
      await page.goto(`${BASE}/supplier`); expect(new URL(page.url()).pathname === "/seller", page.url());
    });

    await step("Sign out ends the session", async () => {
      await page.getByRole("button", { name: "Sign out" }).first().click();
      await page.waitForURL(/signedout=1/, { timeout: 15000 });
      await page.goto(`${BASE}/seller`); expect(page.url().includes("/signin"), page.url());
    });

    await step("Password reset by email", async () => {
      await page.goto(`${BASE}/forgot-password`);
      await page.fill("#fp-email", email);
      await page.getByRole("button", { name: /send reset link/i }).click();
      await page.getByText("If an account uses that email").waitFor({ timeout: 10000 });
      await page.goto(await lastLinkFor(page, email));
      await page.fill("#rp-pw", "new e2e pass 2"); await page.fill("#rp-confirm", "new e2e pass 2");
      await page.getByRole("button", { name: /save password/i }).click();
      await page.waitForURL(/reset=1/, { timeout: 15000 });
      await page.fill("#si-email", email); await page.fill("#si-pw", "new e2e pass 2");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      await page.getByRole("button", { name: "Sign out" }).first().click();
      await page.waitForURL(/signedout=1/);
    });

    await step("Super Admin must set up two-step verification", async () => {
      await page.fill("#si-email", "admin@dev.smarttime.test"); await page.fill("#si-pw", "Dev-admin-2026!");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.waitForURL(/\/signin\/mfa/, { timeout: 20000 });
      await page.goto(`${BASE}/admin`); expect(page.url().includes("/signin/mfa"), "admin reachable before MFA: " + page.url());
      const secret = (await page.locator(".s-secret").innerText()).trim();
      await page.fill("#mfa-code", "000000");
      await page.getByRole("button", { name: /turn on/i }).click();
      await page.getByText("That code is not right").waitFor({ timeout: 10000 });
      await page.fill("#mfa-code", totp(secret));
      await page.getByRole("button", { name: /turn on/i }).click();
      await page.waitForURL(`${BASE}/admin`, { timeout: 20000 });
      await page.getByRole("heading", { name: "Admin overview" }).waitFor();
      expect(await page.getByText("seller.registered").first().isVisible(), "audit log should list the registration");
    });

    await step("Supplier owner lands in the supplier portal", async () => {
      await page.getByRole("button", { name: "Sign out" }).first().click();
      await page.waitForURL(/signedout=1/);
      await page.fill("#si-email", "supplier@dev.smarttime.test"); await page.fill("#si-pw", "Dev-supplier-2026!");
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.waitForURL(`${BASE}/supplier`, { timeout: 20000 });
      await page.getByRole("heading", { name: "Test Supplier (Pvt) Ltd" }).waitFor();
      await page.goto(`${BASE}/seller`); expect(new URL(page.url()).pathname === "/supplier", "supplier reached seller hub: " + page.url());
    });

    await step("No uncaught page errors", async () => expect(errors.length === 0, errors.join(" | ")));
  } catch {
    failed = true;
  } finally {
    await browser.close();
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} } else server.kill();
    console.table(results);
    if (failed || results.some((r) => r.result === "FAIL")) process.exit(1);
    process.exit(0);
  }
})();
