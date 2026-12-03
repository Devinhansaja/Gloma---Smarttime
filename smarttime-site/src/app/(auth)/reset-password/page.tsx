import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, ResetPassword } from "@/components/store/AuthForms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await searchParams;
  return (
    <AuthShell title="Back into your shop in a minute." points={["Reset link by email", "Works for one hour", "Signs out other devices"]}>
      {token ? <ResetPassword token={token} /> : (
        <div className="s-auth__box">
          <h1>This link is incomplete</h1>
          <p>Open the link from your email again, or <Link href="/forgot-password">ask for a new one</Link>.</p>
        </div>
      )}
    </AuthShell>
  );
}
