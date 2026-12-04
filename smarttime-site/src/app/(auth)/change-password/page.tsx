import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth/session";
import { AuthShell, ChangePassword } from "@/components/store/AuthForms";

export const metadata: Metadata = { title: "Choose your password", robots: { index: false } };

export default async function ChangePasswordPage() {
  const auth = await getAuth();
  if (!auth) redirect("/signin");
  if (auth.mfaPending) redirect("/signin/mfa");
  return (
    <AuthShell title="One more step." points={["Only you know your password", "Smarttime can never see it", "Signs out other devices"]}>
      <ChangePassword forced={auth.user.mustChangePassword} />
    </AuthShell>
  );
}
