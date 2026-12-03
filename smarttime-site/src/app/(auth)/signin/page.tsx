import type { Metadata } from "next";
import { AuthShell, SignIn } from "@/components/store/AuthForms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage() {
  return (
    <AuthShell title="Your shop, your customers, zero stock." points={["Profit shown on every product", "Orders tracked to the doorstep", "Profits paid out to you"]}>
      <SignIn />
    </AuthShell>
  );
}
