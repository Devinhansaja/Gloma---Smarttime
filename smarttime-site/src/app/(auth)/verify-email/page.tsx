import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, ResendVerification, VerifyEmailButton } from "@/components/store/AuthForms";
import { devToolsEnabled } from "@/server/env";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { token, sent, email } = await searchParams;
  return (
    <AuthShell title="One more step to open your shop." points={["Confirm your email", "Sign in", "Start adding products"]}>
      <div className="s-auth__box">
        <p className="s-label">Confirm your email</p>
        {token ? (
          <>
            <h1 style={{ marginTop: ".4rem" }}>Confirm your email</h1>
            <p>Press the button to finish setting up your account.</p>
            <VerifyEmailButton token={token} />
          </>
        ) : (
          <>
            <h1 style={{ marginTop: ".4rem" }}>{sent ? "Thanks, you're signed up" : "Need a new link?"}</h1>
            <p>{sent ? <>Smarttime checks every new account. You can sign in as soon as yours is approved. We also sent a confirmation link to <b>{email}</b> (it works for 48 hours).</> : "Enter your email and we will send the confirmation link again."}</p>
            {devToolsEnabled() && (
              <div className="s-note" style={{ margin: "1rem 0" }}>
                <span><b>Development:</b> no email provider is connected, so emails are kept in the <Link href="/dev/outbox">development outbox</Link> instead of being sent.</span>
              </div>
            )}
            <ResendVerification email={email} />
          </>
        )}
        <p className="s-auth__alt"><Link href="/signin">Back to sign in</Link></p>
      </div>
    </AuthShell>
  );
}
