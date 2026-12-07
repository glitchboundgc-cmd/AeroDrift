import { StripeIdentityFlow } from "../../../components/checkout/stripe-identity-flow";

type IdentityPageProps = {
  searchParams: Promise<{ reference?: string | string[]; passenger?: string | string[] }>;
};

export default async function CheckoutIdentityPage({ searchParams }: IdentityPageProps) {
  const params = await searchParams;
  const reference = typeof params.reference === "string" ? params.reference : "";
  const passenger = typeof params.passenger === "string" ? Number(params.passenger) : Number.NaN;

  return (
    <StripeIdentityFlow
      reference={reference}
      initialPassengerIndex={passenger}
    />
  );
}
