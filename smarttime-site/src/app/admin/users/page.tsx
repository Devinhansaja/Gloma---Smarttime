import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { hasPermission } from "@/server/auth/rbac";
import { listUsers } from "@/server/admin/service";
import { resetMfaAction, userStatusAction } from "@/server/admin/actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, fmtDate, fmtDateTime, PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Users" };

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const auth = await requirePermission("users.read", "/admin/users");
  const manage = hasPermission(auth.grants, "users.manage");
  const rows = await listUsers(await getDb(), actorOf(auth), q.slice(0, 100));
  const input = { minHeight: 32, borderRadius: 10, border: "1.5px solid var(--rule-strong)", padding: "0 .6rem", fontSize: ".82rem" } as const;
  return (
    <>
      <PageHead kicker="Admin" title="Users" lead="Every account on the platform. Changes are recorded in the audit log." />
      <form className="p-search" role="search"><input name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search users" /><button className="p-btn p-btn--line" type="submit">Search</button></form>
      {rows.length === 0 ? <Empty>No users found.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>User</th><th>Roles</th><th>Status</th><th>Two-step</th><th>Last sign-in</th>{manage && <th>Actions</th>}</tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id}>
              <td><b>{u.fullName}</b><br /><span style={{ color: "var(--muted)" }}>{u.email}</span><br /><span style={{ color: "var(--muted)", fontSize: ".78rem" }}>Joined {fmtDate(u.createdAt)}</span></td>
              <td>{u.roles.map((r) => r.replace(/_/g, " ")).join(", ") || "—"}</td>
              <td><Status value={u.status} /></td>
              <td>{u.mfa ? "On" : "Off"}</td>
              <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(u.lastLoginAt)}</td>
              {manage && <td style={{ minWidth: "15rem" }}>{u.id === auth.user.id ? <span style={{ color: "var(--muted)" }}>You</span> : (
                <div style={{ display: "grid", gap: ".4rem" }}>
                  {u.status === "active" || u.status === "pending_verification" ? (
                    <ActionForm action={userStatusAction} success="Suspended." className="p-inline">
                      <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="suspended" />
                      <input name="reason" placeholder="Reason" aria-label={`Reason for suspending ${u.email}`} style={input} />
                      <button className="p-btn p-btn--bad p-btn--sm" type="submit">Suspend</button>
                    </ActionForm>
                  ) : (
                    <ActionForm action={userStatusAction} success="Reactivated." className="p-inline">
                      <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="active" />
                      <button className="p-btn p-btn--sm" type="submit">Reactivate</button>
                    </ActionForm>
                  )}
                  {u.mfa && (
                    <ActionForm action={resetMfaAction} success="Two-step reset. They set it up again at next sign-in." confirmText={`Reset two-step verification for ${u.email}? They will be signed out everywhere.`} className="p-inline">
                      <input type="hidden" name="userId" value={u.id} /><button className="p-btn p-btn--line p-btn--sm" type="submit">Reset two-step</button>
                    </ActionForm>
                  )}
                </div>
              )}</td>}
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
