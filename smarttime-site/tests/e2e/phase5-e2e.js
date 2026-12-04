/**
 * End-to-end test of Phase 5 in a real browser: a shop order is packed → the supplier books the test courier (sandbox),
 * prints the waybill and the courier's pickup list, and hands it over → staff simulate an update, record a failed
 * attempt the seller and customer see, then import the courier's CSV report (a bad file first: nothing imported) until
 * it is delivered and the cash is with the courier → the customer finds the order on /track → staff add a courier.
 *   npm run test:e2e   (runs after the Phase 1 to 4 tests)
 * Own Next.js dev server on port 3200 with a fresh PGlite database (.data/e2e-db), seeded with the development test data
 * (scripts/seed-dev.ts: test delivery figures and two test couriers, one of them the sandbox courier).
 */
const { chromium } = require("playwright-core");
const { spawn, execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const env = { ...process.env, DATABASE_URL: "pglite:.data/e2e-db", STORAGE_DIR: ".data/e2e-uploads", NEXT_PUBLIC_SITE_URL: BASE, NEXT_DIST_DIR: ".next-e2e" };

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
const pages = {};
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ step: name, result: "PASS", ms: Date.now() - t }); }
  catch (e) {
    results.push({ step: name, result: "FAIL", ms: Date.now() - t, error: String(e.message).split("\n")[0].slice(0, 170) });
    for (const [k, p] of Object.entries(pages)) await p.screenshot({ path: path.join(ROOT, ".data", `e2e5-fail-${k}.png`), fullPage: true }).catch(() => {});
    throw e;
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
/** Any trace of confidential figures in what a shopper's browser receives (HTML and the React payload). */
const LEAK = /\\?"(smart|smartCents|costCents|cost|profitCents)\\?"\s*:/;

async function waitForServer() {
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`${BASE}/signin`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
  throw new Error("Server did not start");
}
async function signIn(page, email, password) {
  await page.goto(`${BASE}/signin`);
  await page.fill("#si-email", email); await page.fill("#si-pw", password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
}

(async () => {
  for (const d of ["e2e-db", "e2e-uploads"]) fs.rmSync(path.join(ROOT, ".data", d), { recursive: true, force: true });
  execFileSync(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), "scripts/seed-dev.ts"], { cwd: ROOT, env, stdio: "inherit" });
  const server = spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
  let failed = false;
  /** Optional screenshots for a visual check: E2E_SHOTS=<folder>. */
  const shot = async (p, name) => { if (process.env.E2E_SHOTS) await p.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`), fullPage: true }); };
  /** Sri Lankan local time, minutes from now, as a courier report writes it. */
  const local = (min) => new Date(Date.now() + 330 * 60_000 + min * 60_000).toISOString().slice(0, 16).replace("T", " ");
  try {
    await waitForServer();
    const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const shopper = await (await ctx()).newPage();
    const sel = await (await ctx()).newPage();
    const sup = await (await ctx()).newPage();
    const adm = await (await ctx()).newPage();
    Object.assign(pages, { shopper, seller: sel, supplier: sup, admin: adm });
    const errors = [];
    for (const p of [shopper, sel, sup, adm]) p.on("pageerror", (e) => errors.push(e.message));
    let customerUrl = "", ref = "", waybill = "", adminOrderUrl = "";

    await step("A shop order is placed, approved by Smarttime, picked and packed", async () => {
      await shopper.goto(`${BASE}/s/test-shop/kettle`);
      await shopper.getByRole("button", { name: "Buy now" }).click({ timeout: 30000 });
      await shopper.waitForURL(`${BASE}/checkout`, { timeout: 20000 });
      await shopper.getByRole("button", { name: /place order · rs 5,450/i }).waitFor({ timeout: 20000 });
      await shopper.fill("#co-customerName", "E2E Customer");
      await shopper.fill("#co-customerPhone", "077 000 0005");
      await shopper.fill("#co-address", "5 Test Lane");
      await shopper.fill("#co-city", "Kandy");
      await shopper.selectOption("#co-district", "Kandy");
      await shopper.getByRole("button", { name: /place order/i }).click();
      await shopper.waitForURL(/\/orders\/[A-Za-z0-9_-]{20,}$/, { timeout: 30000 });
      customerUrl = shopper.url();
      ref = (await shopper.locator("h2.mono").first().innerText()).trim();
      await signIn(adm, "admin@dev.smarttime.test", "Dev-admin-2026!");
      await adm.waitForURL(/\/signin\/mfa/, { timeout: 20000 });
      const secret = (await adm.locator(".s-secret").innerText()).trim();
      await adm.fill("#mfa-code", totp(secret));
      await adm.getByRole("button", { name: /turn on/i }).click();
      await adm.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 20000 });
      await adm.goto(`${BASE}/admin/orders?tab=confirm`);
      await adm.getByRole("link", { name: ref }).click();
      await adm.getByRole("button", { name: "Approve order" }).click();
      await adm.getByText("Confirmed, stock reserved").first().waitFor({ timeout: 15000 });
      await signIn(sel, "seller@dev.smarttime.test", "Dev-seller-2026!");
      await sel.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      await sel.goto(`${BASE}/seller/orders?tab=all`);
      await sel.getByRole("link", { name: ref }).click();
      await sel.waitForURL(/\/seller\/orders\/[0-9a-f-]{36}$/);
      await signIn(sup, "supplier@dev.smarttime.test", "Dev-supplier-2026!");
      await sup.waitForURL(`${BASE}/supplier`, { timeout: 20000 });
      await sup.goto(`${BASE}/supplier/orders`);
      const parcel = () => sup.locator("article.o-parcel", { hasText: ref });
      for (const [btn, tab] of [["Start picking", "picking"], ["Mark packed", "packed"]]) {
        await parcel().getByRole("button", { name: btn }).click();
        await parcel().waitFor({ state: "detached", timeout: 15000 });
        await sup.goto(`${BASE}/supplier/orders?tab=${tab}`);
      }
      await parcel().getByRole("link", { name: ref }).click();
      await sup.waitForURL(/\/supplier\/orders\/[0-9a-f-]{36}$/);
    });

    await step("Supplier books the test courier; the waybill carries its number and the cash to collect", async () => {
      await sup.selectOption("select[name=providerId]", { label: "Test courier (sandbox) (makes up a test number)" });
      await sup.getByRole("button", { name: "Book courier" }).click();
      const wb = sup.locator("dd.mono", { hasText: /^SBX\d{10}$/ });
      await wb.waitFor({ timeout: 15000 });
      waybill = (await wb.innerText()).trim();
      const html = await (await sup.request.get(`${sup.url()}/waybill`)).text();
      expect(html.includes(waybill) && html.includes("Rs 5,450") && html.includes("E2E Customer") && /TEST, NOT A REAL COURIER/.test(html), "waybill content");
      expect(!/Rs 4,1|Rs 4,3/.test(html), "waybill shows a cost");
    });

    await step("The courier's pickup list is a CSV with the parcel, and only this supplier's", async () => {
      await sup.goto(`${BASE}/supplier/orders?tab=packed`);
      const [dl] = await Promise.all([sup.waitForEvent("download"), sup.getByRole("link", { name: "Test courier (sandbox)" }).click()]);
      const csv = fs.readFileSync(await dl.path(), "utf8");
      expect(csv.startsWith("﻿waybill,order,parcel") && csv.includes(waybill) && csv.includes(ref) && csv.includes("5450.00"), "manifest: " + csv.slice(0, 200));
      const anon = await fetch(`${BASE}/supplier/orders/manifest?provider=x`, { redirect: "manual" });
      expect(anon.status === 307 && (anon.headers.get("location") ?? "").includes("/signin"), "manifest without sign-in: " + anon.status);
      const fake = await fetch(`${BASE}/supplier/orders/manifest?provider=x`, { redirect: "manual", headers: { cookie: "st_session=not-a-session" } });
      expect(fake.status === 401, "manifest with a made-up session: " + fake.status);
    });

    await step("Handing over takes the parcel to Sent; the customer sees the waybill", async () => {
      const parcel = () => sup.locator("article.o-parcel", { hasText: ref });
      await parcel().getByRole("button", { name: "Ready for dispatch" }).click();
      await parcel().waitFor({ state: "detached", timeout: 15000 }); // the action finished and the parcel left this tab
      await sup.goto(`${BASE}/supplier/orders?tab=ready`);
      await parcel().getByRole("button", { name: "Handed to the courier" }).click();
      await parcel().waitFor({ state: "detached", timeout: 15000 });
      await sup.goto(`${BASE}/supplier/orders?tab=dispatched`);
      await sup.locator("article.o-parcel", { hasText: ref }).getByText("Dispatched").first().waitFor();
      await shopper.goto(customerUrl);
      await shopper.getByText(waybill).waitFor();
      await shopper.getByText("Handed to the courier").waitFor();
    });

    await step("Staff simulate the test courier and record a failed attempt; seller and customer see it", async () => {
      await adm.goto(`${BASE}/admin/shipments`);
      await adm.getByRole("cell", { name: waybill }).waitFor();
      await adm.getByRole("link", { name: ref }).click();
      await adm.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/);
      adminOrderUrl = adm.url();
      await adm.getByRole("button", { name: /simulate next update/i }).click();
      await adm.getByText("Test courier: in transit.").waitFor({ timeout: 15000 });
      await adm.reload();
      await adm.getByText("Record a courier update").click();
      await adm.selectOption("select[name=status]", "failed_attempt");
      await adm.fill("input[name=note]", "Customer not at home");
      await adm.getByRole("button", { name: "Save update" }).click();
      await adm.getByText("Update saved.").waitFor({ timeout: 15000 });
      await sel.reload();
      await sel.getByText(/couldn.t deliver a parcel/).waitFor();
      await sel.getByText("Customer not at home").first().waitFor();
      await shot(sel, "seller-order-failed");
      await shot(adm, "admin-order-failed");
      await shopper.goto(customerUrl);
      await shopper.getByText(/couldn.t deliver it/).waitFor();
      expect(!(await shopper.getByText("Customer not at home").count()), "courier note shown to the customer");
    });

    await step("A bad courier report imports nothing; the good one delivers the parcel", async () => {
      await adm.goto(`${BASE}/admin/shipments`);
      await adm.selectOption("#imp-c", { label: "Test courier (sandbox)" });
      const bad = `tracking_number,status,occurred_at\n${waybill},delivered,04/12/2026 10:00\nNOPE-1234,delivered,${local(1)}\n`;
      await adm.setInputFiles("#imp-f", { name: "report.csv", mimeType: "text/csv", buffer: Buffer.from(bad) });
      await adm.getByRole("button", { name: /check and import/i }).click();
      await adm.getByText(/Nothing was imported: 2 rows need fixing/).waitFor({ timeout: 15000 });
      await adm.getByText(/Unreadable time/).waitFor();
      await shot(adm, "admin-shipments-import-errors");
      const good = `tracking_number,status,occurred_at,location,received_by\n${waybill},out for delivery,${local(1)},Kandy,\n${waybill},delivered,${local(2)},Kandy,E2E Customer\n`;
      await adm.setInputFiles("#imp-f", { name: "report.csv", mimeType: "text/csv", buffer: Buffer.from(good) });
      await adm.getByRole("button", { name: /check and import/i }).click();
      await adm.getByText(/2 rows read: 2 applied/).waitFor({ timeout: 15000 });
      await adm.getByRole("button", { name: /check and import/i }).click();
      await adm.getByText(/0 applied; 2 already recorded/).waitFor({ timeout: 15000 });
      await adm.goto(adminOrderUrl);
      await adm.getByText("Cash collected").first().waitFor();
      await adm.getByText("Received by").waitFor();
      await shot(adm, "admin-order-delivered");
    });

    await step("The customer finds the order on /track with the order number and phone", async () => {
      const t = await (await browser.newContext()).newPage();
      t.on("pageerror", (e) => errors.push(e.message));
      await t.goto(`${BASE}/track`);
      await t.fill("#tr-ref", ref.toLowerCase());
      await t.fill("#tr-phone", "0770000099");
      await t.getByRole("button", { name: "Track order" }).click();
      await t.getByText(/couldn.t find an order with that number and phone/).waitFor({ timeout: 15000 });
      expect(await t.inputValue("#tr-ref") === ref.toLowerCase(), "typed order number lost");
      await t.fill("#tr-phone", "+94 77 000 0005");
      await t.getByRole("button", { name: "Track order" }).click();
      await t.waitForURL(/\/orders\/[A-Za-z0-9_-]{20,}$/, { timeout: 15000 });
      expect(t.url() === customerUrl, "tracked to a different page");
      await t.getByText(/Delivered\. You paid/).waitFor();
      await t.locator(".s-track li[aria-current=step]", { hasText: "Delivered" }).waitFor();
    });

    await step("Staff add a courier; a bad tracking address is refused", async () => {
      await adm.goto(`${BASE}/admin/couriers`);
      await adm.fill("#cr-name", "E2E Courier");
      await adm.fill("#cr-code", "e2e-courier");
      await adm.fill("#cr-url", "http://courier.example/track");
      await adm.getByRole("button", { name: "Add courier" }).click();
      await adm.getByText(/starting with https:\/\//).first().waitFor({ timeout: 15000 });
      await adm.fill("#cr-url", "https://courier.example/track?n={tracking}");
      await adm.getByRole("button", { name: "Add courier" }).click();
      await adm.getByRole("cell", { name: /E2E Courier/ }).waitFor({ timeout: 15000 });
      const row = adm.locator("tr", { hasText: "E2E Courier" });
      await row.getByRole("button", { name: "Switch off" }).click();
      await row.getByRole("button", { name: "Switch on" }).waitFor({ timeout: 15000 });
      await row.locator(".p-pill", { hasText: /^Off$/ }).waitFor();
      await shot(adm, "admin-couriers");
    });

    await step("No page errors", async () => { expect(errors.length === 0, errors.join(" | ")); });
  } catch { failed = true; }
  finally {
    await browser.close();
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} } else server.kill();
    console.table(results);
    process.exit(failed || results.some((r) => r.result === "FAIL") ? 1 : 0);
  }
})();
