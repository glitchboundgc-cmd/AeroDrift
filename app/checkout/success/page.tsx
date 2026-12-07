import type { Metadata } from "next";
import { StripeSuccess } from "../../../components/checkout/stripe-success";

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

  return <StripeSuccess sessionId={sessionId} />;
}
