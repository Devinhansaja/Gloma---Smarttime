import { supplierContext } from "@/server/auth/current";
import { getSupplier } from "@/server/supplier/service";
import { removeDocumentAction, submitApplicationAction, uploadDocumentAction } from "@/server/supplier/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, fmtBytes, fmtDateTime, PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Verification" };

const KIND: Record<string, string> = { business_registration: "Business registration certificate", owner_nic: "Owner's NIC", bank_proof: "Bank account proof", other: "Other" };

export default async function Verification() {
  const { actor, org, db } = await supplierContext();
  const data = (await getSupplier(db, actor, org.id))!;
  const editable = ["pending_verification", "rejected", "approved"].includes(org.status);
  const canSubmit = ["pending_verification", "rejected"].includes(org.status);
  const canManage = actor.grants.some((g) => g.organizationId === org.id && g.role === "supplier_owner");
  return (
    <>
      <PageHead kicker="Supplier" title="Verification" lead={<>Smarttime checks every supplier before their products reach sellers. Status: <Status value={org.status} /></>} />
      {org.status === "rejected" && org.statusReason && <div className="s-note" style={{ marginBottom: "1rem", background: "var(--bad-bg)", color: "var(--bad)" }}><span><b>Changes needed:</b> {org.statusReason}</span></div>}
      <div className="p-grid">
        <section className="p-card" aria-labelledby="docs-h">
          <h2 id="docs-h">Documents</h2>
          {data.docs.length === 0 ? <Empty>No documents yet. Start with your business registration certificate.</Empty> : (
            <div className="p-scroll">
              <table className="p-table">
                <thead><tr><th>Type</th><th>File</th><th>Uploaded</th><th /></tr></thead>
                <tbody>
                  {data.docs.map((d) => (
                    <tr key={d.id}>
                      <td>{KIND[d.kind]}</td>
                      <td><a href={`/media/documents/${d.id}`} target="_blank" rel="noopener">{d.fileName}</a> <span style={{ color: "var(--muted)" }}>· {fmtBytes(d.bytes)}</span></td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(d.createdAt)}</td>
                      <td>{editable && canManage && (
                        <form action={removeDocumentAction}><input type="hidden" name="documentId" value={d.id} /><button className="p-btn p-btn--line p-btn--sm" type="submit">Remove</button></form>
                      )}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editable && canManage && (
            <div style={{ marginTop: "1.2rem" }}>
              <ActionForm action={uploadDocumentAction} success="Uploaded." reset>
                <input type="hidden" name="organizationId" value={org.id} />
                <div className="p-row">
                  <div className="s-field">
                    <label htmlFor="doc-kind">Document type</label>
                    <select id="doc-kind" name="kind" defaultValue="business_registration">
                      {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div className="s-field">
                    <label htmlFor="doc-file">File (PDF, JPG or PNG, up to 10 MB)</label>
                    <input id="doc-file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" />
                    <FieldError name="file" />
                  </div>
                </div>
                <div><button className="p-btn p-btn--line" type="submit">Upload</button></div>
              </ActionForm>
            </div>
          )}
        </section>
        <aside className="p-card" aria-labelledby="app-h">
          <h2 id="app-h">Your application</h2>
          <dl className="p-dl">
            <dt>Business</dt><dd>{org.name}</dd>
            <dt>Registered name</dt><dd>{org.legalName ?? "—"}</dd>
            <dt>Registration no.</dt><dd>{org.registrationNo ?? "—"}</dd>
            <dt>District</dt><dd>{org.district ?? "—"}</dd>
            <dt>Address</dt><dd>{org.address ?? "—"}</dd>
            <dt>Contact</dt><dd>{org.contactEmail}<br />{org.contactPhone}</dd>
          </dl>
          {canSubmit && canManage && (
            <div style={{ marginTop: "1.2rem" }}>
              <ActionForm action={submitApplicationAction} success="Submitted. We will email you when it has been reviewed.">
                <input type="hidden" name="organizationId" value={org.id} />
                <button className="p-btn" type="submit">{org.status === "rejected" ? "Submit again" : "Submit for review"}</button>
              </ActionForm>
            </div>
          )}
          {org.status === "under_review" && <p style={{ marginTop: "1rem", fontSize: ".9rem" }}>Your application is with Smarttime. You can already prepare product drafts.</p>}
          {org.status === "approved" && <p style={{ marginTop: "1rem", fontSize: ".9rem" }}>Approved by Smarttime. Keep your documents up to date here.</p>}
        </aside>
      </div>
    </>
  );
}
