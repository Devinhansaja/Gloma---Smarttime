import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, MfaForm } from "@/components/store/AuthForms";
import { getAuth } from "@/server/auth/session";
import { homeFor } from "@/server/auth/rbac";
import { beginMfaEnrollment } from "@/server/auth/service";
import { getDb } from "@/server/db/client";
import { encryptionKey } from "@/server/env";
import { signOutAction } from "@/server/auth/actions";

export const metadata: Metadata = { title: "Two-step verification", robots: { index: false } };

export default async function MfaPage() {
  const auth = await getAuth();
  if (!auth) redirect("/signin");
  if (!auth.mfaPending) redirect(homeFor(auth.grants));
  const enroll = auth.user.mfaEnabledAt ? undefined : (await beginMfaEnrollment(await getDb(), auth.user.id, encryptionKey())) ?? undefined;
  return (
    <AuthShell title="Staff accounts use two-step verification." points={["Protects payouts and customer data", "Works with any authenticator app", "Codes change every 30 seconds"]}>
      <div className="s-auth__box">
        <p className="s-label">Two-step verification</p>
        <h1 style={{ marginTop: ".4rem" }}>{enroll ? "Set up your authenticator" : "Enter your code"}</h1>
        <p>{enroll ? "Your role needs a second step at every sign-in." : "Open your authenticator app for the current code."}</p>
        <MfaForm enroll={enroll} />
        <form action={signOutAction} className="s-auth__alt"><button type="submit" className="d-link-btn">Cancel and sign out</button></form>
        <p className="s-auth__alt">Lost your device? Ask a Super Admin to reset your two-step verification.</p>
      </div>
    </AuthShell>
  );
}
