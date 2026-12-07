import type { Metadata } from "next";
import { ResetPasswordForm } from "../../components/auth/reset-password-form";
import { ResetShell } from "../../components/auth/reset-shell";

export const metadata: Metadata = {
  title: "Choose a new password | AeroDrift",
  robots: { index: false },
};

type ResetPasswordPageProps = {
  searchParams: Promise<{
    token?: string | string[] | undefined;
  }>;
};

const getFirstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;
  const token = getFirstParam(params.token) || "";

  return (
    <ResetShell
      title="Choose a new password."
      description="Set a new password for your AeroDrift account. Reset links expire after 30 minutes and can be used once."
    >
      <ResetPasswordForm token={token} />
    </ResetShell>
  );
}
