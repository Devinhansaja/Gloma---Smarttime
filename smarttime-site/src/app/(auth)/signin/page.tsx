import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, SignIn } from "@/components/store/AuthForms";
import { getAuth } from "@/server/auth/session";
import { homeFor } from "@/server/auth/rbac";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

const NOTICES: Record<string, string> = {
  verified: "Your email is confirmed. Sign in to open your shop.",
  reset: "Your password is changed. Sign in with the new one.",
  signedout: "You are signed out.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const auth = await getAuth();
  if (auth && !auth.mfaPending) redirect(homeFor(auth.grants));
  const notice = Object.keys(NOTICES).find((k) => sp[k]);
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  return (
    <AuthShell title="Your shop, your customers, zero stock." points={["Profit shown on every product", "Orders tracked to the doorstep", "Profits paid out to you"]}>
      <SignIn next={next} notice={notice ? NOTICES[notice] : undefined} />
    </AuthShell>
  );
}
