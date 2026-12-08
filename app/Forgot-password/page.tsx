import type { Metadata } from "next";
import { ForgotPasswordForm } from "../../components/auth/forgot-password-form";
import { ResetShell } from "../../components/auth/reset-shell";

export const metadata: Metadata = {
  title: "Reset password | AeroDrift",
  robots: { index: false },
};

type ForgotPasswordPageProps = {
  searchParams: Promise<{
    email?: string | string[] | undefined;
    mode?: string | string[] | undefined;
  }>;
};

const getFirstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const params = await searchParams;
  const email = getFirstParam(params.email) || "";
  const isPasswordSetup = getFirstParam(params.mode) === "setup";

  return (
    <ResetShell
      title={isPasswordSetup ? "Add a password." : "Reset password."}
      description={isPasswordSetup
        ? "Verify your email with a one-time link to add a password. Your saved travelers and bookings stay on this account."
        : "Enter the email on your AeroDrift account to create a one-time password link."}
    >
      <ForgotPasswordForm initialEmail={email} mode={isPasswordSetup ? "setup" : "reset"} />
    </ResetShell>
  );
}
