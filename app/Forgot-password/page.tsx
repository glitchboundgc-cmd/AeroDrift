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
  }>;
};

const getFirstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const params = await searchParams;
  const email = getFirstParam(params.email) || "";

  return (
    <ResetShell
      title="Reset password."
      description="Enter the email on your AeroDrift account to create a one-time reset link."
    >
      <ForgotPasswordForm initialEmail={email} />
    </ResetShell>
  );
}
