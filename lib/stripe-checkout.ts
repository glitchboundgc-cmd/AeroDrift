import type Stripe from "stripe";
import { decryptCheckoutDraft, encryptCheckoutDraft } from "./account-security";
import { getAccountSession } from "./account-session";
import { duffelHeaders } from "./duffel";
import { createDuffelOrder, type DuffelOrderDraft } from "./duffel-order";
import { prisma } from "./prisma";
import { getStripe, getStripeMode, toStripeMinorUnits } from "./stripe";
import { removeStripeIdentityState, type StripeIdentityDraft } from "./stripe-identity";

type OfferService = {
  id?: string;
  total_amount?: string;
  total_currency?: string;
  maximum_quantity?: number;
};

type OfferResponse = {
  data?: {
    total_amount?: string;
    total_currency?: string;
    passengers?: Array<{ id?: string }>;
    available_services?: OfferService[];
  };
};

type SeatMapService = {
  id?: string;
  total_amount?: string;
  total_currency?: string;
};

type SeatMapElement = {
  type?: string;
  available_services?: SeatMapService[];
};

type SeatMapResponse = {
  data?: Array<{
    cabins?: Array<{
      rows?: Array<{
        sections?: Array<{ elements?: SeatMapElement[] }>;
      }>;
    }>;
  }>;
};

export type StripeCompleteResult =
  | {
      ok: true;
      draft: DuffelOrderDraft;
      orderId: string;
      bookingReference: string;
      alreadyCompleted: boolean;
    }
  | { ok: false; status: number; error: string; uncertain?: boolean };

const roundMoney = (value: number) => Math.round(value * 100) / 100;

export async function priceStripeDraft(draft: DuffelOrderDraft, token: string) {
  const [offerResponse, seatResponse] = await Promise.all([
    fetch(`https://api.duffel.com/air/offers/${encodeURIComponent(draft.offerId)}`, {
      headers: duffelHeaders(token),
      cache: "no-store",
    }),
    fetch(`https://api.duffel.com/air/seat_maps?offer_id=${encodeURIComponent(draft.offerId)}`, {
      headers: duffelHeaders(token),
      cache: "no-store",
    }),
  ]);

  if (!offerResponse.ok) {
    throw new Error("The selected fare is no longer available. Search again.");
  }

  const offer = (await offerResponse.json() as OfferResponse).data;
  if (!offer) throw new Error("The selected fare is no longer available. Search again.");

  const offerPassengers = offer.passengers?.length || 0;
  if (
    offerPassengers !== draft.passengers.length
    || offer.passengers?.some((passenger) => typeof passenger.id !== "string" || !passenger.id)
  ) {
    throw new Error("The fare is no longer available for this number of travelers. Search again.");
  }

  const currency = offer.total_currency || draft.currency || "USD";
  const servicePrices = new Map<string, { amount: number; maximum: number }>();

  for (const service of offer.available_services || []) {
    if (!service.id) continue;
    const amount = Number(service.total_amount || 0);
    if (!Number.isFinite(amount)) continue;
    servicePrices.set(service.id, {
      amount,
      maximum: Math.max(1, Number(service.maximum_quantity || 1)),
    });
  }

  if (seatResponse.ok) {
    const seatData = await seatResponse.json() as SeatMapResponse;
    for (const map of seatData.data || []) {
      for (const cabin of map.cabins || []) {
        for (const row of cabin.rows || []) {
          for (const section of row.sections || []) {
            for (const element of section.elements || []) {
              if (element.type !== "seat") continue;
              for (const service of element.available_services || []) {
                if (!service.id) continue;
                const amount = Number(service.total_amount || 0);
                if (!Number.isFinite(amount)) continue;
                servicePrices.set(service.id, { amount, maximum: 1 });
              }
            }
          }
        }
      }
    }
  }

  let servicesTotal = 0;
  for (const service of draft.services || []) {
    const price = servicePrices.get(service.id);
    if (!price) throw new Error("A selected seat or bag is no longer available. Review the selection.");
    const quantity = service.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > price.maximum) {
      throw new Error("A selected bag quantity is no longer available.");
    }
    servicesTotal += price.amount * quantity;
  }

  return {
    amount: roundMoney(Number(offer.total_amount || 0) + servicesTotal),
    currency,
  };
}

export async function assertStripeLiveAccountReady() {
  if (getStripeMode() !== "live") return;
  const account = await getStripe().accounts.retrieveCurrent();
  if (!account.charges_enabled || account.capabilities?.card_payments !== "active") {
    throw new Error("Stripe live card payments are unavailable until account onboarding and card payments are active.");
  }
}

export async function createStripeCheckoutSession(
  draft: StripeIdentityDraft,
  token: string,
  origin: string,
  verifiedPayment?: { id: string; reference: string },
) {
  const stripe = getStripe();
  await assertStripeLiveAccountReady();

  const priced = await priceStripeDraft(draft, token);

  if (typeof draft.amount === "number" && Number.isFinite(draft.amount) && Math.abs(draft.amount - priced.amount) > 0.01) {
    throw new Error("The fare total changed. Review the trip and try again.");
  }

  const reference = verifiedPayment?.reference || crypto.randomUUID();
  const account = await getAccountSession();
  const checkoutDraft = removeStripeIdentityState(draft);
  const finalDraft: DuffelOrderDraft = {
    ...checkoutDraft,
    amount: priced.amount,
    currency: priced.currency,
    paymentProvider: "stripe",
    paymentReference: reference,
    paymentStatus: "pending",
    ownerEmail: account?.email,
  };

  const payment = verifiedPayment
    ? verifiedPayment
    : await prisma.checkoutPayment.create({
        data: {
          reference,
          provider: "stripe",
          amount: priced.amount,
          currency: priced.currency,
          status: "pending",
          draftJson: encryptCheckoutDraft(JSON.stringify(finalDraft)),
        },
      });

  try {
    const route = draft.flight?.route || "Flight booking";
    const airline = draft.flight?.airline || "AeroDrift";
    const travelerLabel = draft.passengers.length === 1 ? "1 traveler" : `${draft.passengers.length} travelers`;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["card"],
      customer_email: draft.passengers[0]?.email || undefined,
      client_reference_id: reference,
      metadata: { reference, offerId: draft.offerId },
      payment_intent_data: { metadata: { reference, offerId: draft.offerId } },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: priced.currency.toLowerCase(),
          unit_amount: toStripeMinorUnits(priced.amount, priced.currency),
          product_data: {
            name: `${airline} ${route}`.slice(0, 120),
            description: `${travelerLabel} · seats and bags included`.slice(0, 200),
          },
        },
      }],
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/Account/messages?${new URLSearchParams({
        outcome: "cancelled",
        messageId: `cancelled:${reference}`,
      }).toString()}`,
      locale: "auto",
    }, { idempotencyKey: `stripe-checkout-${reference}` });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: {
        stripeSessionId: session.id,
        amount: priced.amount,
        currency: priced.currency,
        status: "pending",
        error: null,
        draftJson: encryptCheckoutDraft(JSON.stringify(finalDraft)),
      },
    });

    return { url: session.url, reference, amount: priced.amount, currency: priced.currency };
  } catch (error) {
    if (!verifiedPayment) {
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: {
          status: "failed",
          error: error instanceof Error ? error.message : "Stripe checkout could not be created.",
        },
      });
    }
    throw error;
  }
}

export async function completeStripePayment(sessionId: string): Promise<StripeCompleteResult> {
  const payment = await prisma.checkoutPayment.findUnique({ where: { stripeSessionId: sessionId } });
  if (!payment) return { ok: false, status: 404, error: "Stripe payment record not found." };

  let draft: DuffelOrderDraft;
  try {
    const storedDraft = payment.draftJson.startsWith("v1.")
      ? decryptCheckoutDraft(payment.draftJson)
      : payment.draftJson;
    draft = JSON.parse(storedDraft) as DuffelOrderDraft;
    if (!payment.draftJson.startsWith("v1.")) {
      try {
        await prisma.checkoutPayment.update({
          where: { id: payment.id },
          data: { draftJson: encryptCheckoutDraft(JSON.stringify(draft)) },
        });
      } catch (error) {
        console.error("[stripe] Legacy checkout draft could not be encrypted.", error);
      }
    }
  } catch {
    return { ok: false, status: 500, error: "Stored booking details could not be read." };
  }

  if (payment.status === "completed" && payment.orderId) {
    return {
      ok: true,
      draft,
      orderId: payment.orderId,
      bookingReference: payment.bookingReference || payment.orderId,
      alreadyCompleted: true,
    };
  }

  if (payment.orderId) {
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: { status: "completed", bookingReference: payment.bookingReference || payment.orderId },
    });
    return {
      ok: true,
      draft,
      orderId: payment.orderId,
      bookingReference: payment.bookingReference || payment.orderId,
      alreadyCompleted: true,
    };
  }

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.livemode !== (getStripeMode() === "live")) {
    return { ok: false, status: 409, error: "This Stripe session belongs to a different payment mode." };
  }
  if (session.payment_status !== "paid") {
    return { ok: false, status: 409, error: "Stripe has not confirmed this payment yet." };
  }

  const expectedMinor = toStripeMinorUnits(payment.amount, payment.currency);
  if (
    session.amount_total !== expectedMinor
    || session.currency?.toUpperCase() !== payment.currency.toUpperCase()
  ) {
    return { ok: false, status: 409, error: "The paid amount or currency does not match the booking total." };
  }
  if (session.client_reference_id !== payment.reference || session.metadata?.reference !== payment.reference) {
    return { ok: false, status: 409, error: "The Stripe session does not match the booking payment." };
  }

  const claim = await prisma.checkoutPayment.updateMany({
    where: { id: payment.id, status: { in: ["pending", "failed"] } },
    data: { status: "processing", error: null },
  });

  if (claim.count === 0) {
    const latest = await prisma.checkoutPayment.findUnique({ where: { id: payment.id } });
    if (latest?.status === "completed" && latest.orderId) {
      return {
        ok: true,
        draft,
        orderId: latest.orderId,
        bookingReference: latest.bookingReference || latest.orderId,
        alreadyCompleted: true,
      };
    }
    if (latest?.status === "processing") {
      return {
        ok: false,
        status: 202,
        error: latest.error || "A booking request is still being processed. The payment is kept pending to avoid a duplicate airline order. Contact support if confirmation does not arrive.",
        uncertain: true,
      };
    }
    return { ok: false, status: 409, error: "This payment is already being processed." };
  }

  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token) {
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: { status: "failed", error: "Duffel is not configured." },
    });
    return { ok: false, status: 503, error: "Duffel is not configured." };
  }

  const orderedDraft: DuffelOrderDraft = {
    ...draft,
    paymentProvider: "stripe",
    paymentReference: payment.reference,
    paymentStatus: "paid",
  };

  let latestPrice: Awaited<ReturnType<typeof priceStripeDraft>>;
  try {
    latestPrice = await priceStripeDraft(orderedDraft, token);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The fare could not be revalidated.";
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: { status: "failed", error: message },
    });
    return {
      ok: false,
      status: 409,
      error: "Payment was received, but the fare or selected services could not be revalidated. Contact support before trying again.",
    };
  }
  if (
    Math.abs(latestPrice.amount - payment.amount) > 0.01
    || latestPrice.currency.toUpperCase() !== payment.currency.toUpperCase()
  ) {
    const message = "The fare or selected services changed after payment.";
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: { status: "failed", error: message },
    });
    return {
      ok: false,
      status: 409,
      error: "Payment was received, but the fare or selected services changed. Contact support to resolve the payment before trying again.",
    };
  }

  const order = await createDuffelOrder(orderedDraft, token);
  if (!order.ok) {
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: order.uncertain
        ? { error: order.error }
        : { status: "failed", error: order.error },
    });
    return {
      ok: false,
      status: order.status,
      error: order.error,
      ...(order.uncertain ? { uncertain: true } : {}),
    };
  }

  try {
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: {
        status: "completed",
        orderId: order.orderId,
        bookingReference: order.bookingReference,
        error: null,
      },
    });
  } catch (error) {
    const message = `Duffel confirmed order ${order.bookingReference}, but the payment record could not be updated. Contact support before trying again.`;
    console.error("[stripe] Airline order was confirmed but payment completion could not be saved.", error);
    return { ok: false, status: 202, error: message, uncertain: true };
  }

  return {
    ok: true,
    draft: orderedDraft,
    orderId: order.orderId,
    bookingReference: order.bookingReference,
    alreadyCompleted: false,
  };
}

export function getStripeSessionDetails(session: Stripe.Checkout.Session) {
  return {
    status: session.status,
    paymentStatus: session.payment_status,
    amountTotal: session.amount_total,
    currency: session.currency,
  };
}
