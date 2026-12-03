import type { Metadata } from "next";
import { AuthShell, ForgotPassword } from "@/components/store/AuthForms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Back into your shop in a minute." points={["Reset link by email", "Works for one hour", "Signs out other devices"]}>
      <ForgotPassword />
    </AuthShell>
  );
}
