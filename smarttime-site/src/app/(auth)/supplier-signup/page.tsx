import type { Metadata } from "next";
import { AuthShell } from "@/components/store/AuthForms";
import SupplierSignup from "@/components/store/SupplierSignup";

export const metadata: Metadata = { title: "Become a supplier", description: "Apply to supply products to Smarttime.lk sellers." };

export default function SupplierSignupPage() {
  return (
    <AuthShell title="Your stock, sold by resellers across Sri Lanka." points={["Verified suppliers only", "You set your supplier price", "Orders sent to you to pack"]}>
      <SupplierSignup />
    </AuthShell>
  );
}
