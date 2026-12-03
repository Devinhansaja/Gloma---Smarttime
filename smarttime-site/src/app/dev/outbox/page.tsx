import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import "@/styles/store.css";
import { getDb } from "@/server/db/client";
import { emailOutbox } from "@/server/db/schema";
import { devToolsEnabled } from "@/server/env";

export const metadata: Metadata = { title: "Development outbox", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Development only: shows the emails the platform would have sent. Returns 404 in production. */
export default async function OutboxPage() {
  if (!devToolsEnabled()) notFound();
  const db = await getDb();
  const mails = await db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(30);
  const linkify = (t: string) => t.split(/(https?:\/\/\S+)/g).map((part, i) => (/^https?:\/\//.test(part) ? <a key={i} href={part} style={{ textDecoration: "underline", overflowWrap: "anywhere" }}>{part}</a> : part));
  return (
    <main id="main" className="s-wrap" style={{ paddingBlock: "3rem", maxWidth: 820 }}>
      <p className="s-label">Development only</p>
      <h1 style={{ fontSize: "2rem", fontWeight: 600, margin: ".4rem 0 1rem" }}>Email outbox</h1>
      <p style={{ color: "var(--muted)", marginBottom: "1.5rem" }}>No email provider is configured, so nothing below was sent. Newest first (last 30).</p>
      {mails.length === 0 && <p>No emails yet.</p>}
      <div style={{ display: "grid", gap: "1rem" }}>
        {mails.map((m) => (
          <article key={m.id} style={{ border: "1px solid var(--rule)", borderRadius: 16, padding: "1rem 1.2rem", background: "var(--card)" }}>
            <p className="mono" style={{ fontSize: ".8rem", color: "var(--muted)" }}>{m.createdAt.toISOString()} · to {m.toAddress} · {m.template}</p>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 600, margin: ".3rem 0 .6rem" }}>{m.subject}</h2>
            <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: ".92rem" }}>{linkify(m.bodyText)}</pre>
          </article>
        ))}
      </div>
    </main>
  );
}
