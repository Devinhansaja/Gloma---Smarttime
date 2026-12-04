import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { getSupplier } from "@/server/supplier/service";
import { reviewSupplierAction } from "@/server/supplier/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, fmtBytes, fmtDateTime, PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Supplier" };
const KIND: Record<string, string> = { business_registration: "Business registration", owner_nic: "Owner's NIC", bank_proof: "Bank proof", other: "Other" };
const DECISIONS: Record<string, { key: string; label: string; tone?: string; reason?: boolean }[]> = {
  pending_verification: [{ key: "approve", label: "Approve supplier (no documents yet)" }],
  under_review: [{ key: "approve", label: "Approve supplier" }, { key: "reject", label: "Ask for changes", tone: "bad", reason: true }],
  approved: [{ key: "suspend", label: "Suspend", tone: "bad", reason: true }],
  suspended: [{ key: "reinstate", label: "Reinstate" }],
};

export default async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const auth = await requirePermission("suppliers.review", "/admin/suppliers");
  const data = await getSupplier(await getDb(), actorOf(auth), id);
  if (!data) notFound();
  const { org, docs } = data;
  const decisions = DECISIONS[org.status] ?? [];
  return (
    <>
      <PageHead kicker="Suppliers" title={org.name} lead={<>Status: <Status value={org.status} />{org.reviewedAt && <> · last decision {fmtDateTime(org.reviewedAt)}</>}</>}
        actions={<Link className="p-btn p-btn--line" href="/admin/suppliers">All suppliers</Link>} />
      <div className="p-grid">
        <div>
          <section className="p-card"><h2>Business</h2>
            <dl className="p-dl">
              <dt>Registered name</dt><dd>{org.legalName ?? "—"}</dd>
              <dt>Registration no.</dt><dd>{org.registrationNo ?? "—"}</dd>
              <dt>District</dt><dd>{org.district ?? "—"}</dd>
              <dt>Address</dt><dd>{org.address ?? "—"}</dd>
              <dt>Contact</dt><dd>{org.contactEmail} · {org.contactPhone}</dd>
              <dt>Applied</dt><dd>{fmtDateTime(org.createdAt)}</dd>
              {org.statusReason && <><dt>Last reason</dt><dd>{org.statusReason}</dd></>}
            </dl>
          </section>
          <section className="p-card"><h2>Documents</h2>
            {docs.length === 0 ? <Empty>No documents uploaded.</Empty> : (
              <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: ".5rem" }}>
                {docs.map((d) => <li key={d.id}><b>{KIND[d.kind]}</b>: <a href={`/media/documents/${d.id}`} target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>{d.fileName}</a> <span style={{ color: "var(--muted)" }}>· {fmtBytes(d.bytes)} · {fmtDateTime(d.createdAt)}</span></li>)}
              </ul>
            )}
            <p style={{ fontSize: ".82rem", color: "var(--muted)", marginTop: ".8rem" }}>Opening a document is recorded in the audit log.</p>
          </section>
        </div>
        <aside className="p-card"><h2>Decision</h2>
          {decisions.length === 0 ? <p style={{ fontSize: ".9rem" }}>{org.status === "pending_verification" ? "The supplier has not submitted the application yet." : "No decision available in this status."}</p> : decisions.map((d) => (
            <ActionForm key={d.key} action={reviewSupplierAction} success="Saved. The supplier has been emailed." className="p-form" >
              <input type="hidden" name="organizationId" value={org.id} />
              <input type="hidden" name="decision" value={d.key} />
              {d.reason && <div className="s-field"><label htmlFor={`r-${d.key}`}>Reason (the supplier sees this)</label><textarea id={`r-${d.key}`} name="reason" rows={3} maxLength={1000} /><FieldError name="reason" /></div>}
              <div><button className={`p-btn${d.tone === "bad" ? " p-btn--bad" : ""}`} type="submit">{d.label}</button></div>
            </ActionForm>
          ))}
        </aside>
      </div>
    </>
  );
}
