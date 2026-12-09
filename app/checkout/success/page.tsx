import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StripeSuccess } from "../../../components/checkout/stripe-success";
import { getAccountSession } from "../../../lib/account-session";

export const metadata: Metadata = {
  title: "Booking confirmation | AeroDrift",
  robots: { index: false },
};

type StripeSuccessPageProps = {
  searchParams: Promise<{ session_id?: string | string[] | undefined }>;
};

export default async function StripeSuccessPage({ searchParams }: StripeSuccessPageProps) {
  const params = await searchParams;
  const sessionId = Array.isArray(params.session_id) ? params.session_id[0] || "" : params.session_id || "";
  const session = await getAccountSession();

  if (!session) {
    const callbackUrl = `/checkout/success?${new URLSearchParams({ session_id: sessionId }).toString()}`;
    redirect(`/Login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  return <StripeSuccess sessionId={sessionId} scope={session.email} />;
}
