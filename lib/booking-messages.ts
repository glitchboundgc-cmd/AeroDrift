export type BookingMessageStatus = "success" | "failed" | "cancelled" | "attention";

export type BookingMessage = {
  id: string;
  status: BookingMessageStatus;
  title: string;
  body: string;
  route?: string;
  reference?: string;
  createdAt: string;
};

export type BookingMessageInput = Omit<BookingMessage, "id" | "createdAt"> & {
  scope: string;
};

const storageKey = (scope: string) => `aerodrift-booking-messages:${encodeURIComponent(scope.trim().toLowerCase())}`;
const MAX_MESSAGES = 50;

const isBookingMessage = (value: unknown): value is BookingMessage => {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<BookingMessage>;
  return typeof message.id === "string"
    && (message.status === "success" || message.status === "failed" || message.status === "cancelled" || message.status === "attention")
    && typeof message.title === "string"
    && typeof message.body === "string"
    && typeof message.createdAt === "string";
};

export function readBookingMessages(scope: string): BookingMessage[] {
  const stored = window.localStorage.getItem(storageKey(scope));
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) throw new Error("Saved booking messages have an invalid format.");
  return parsed.filter(isBookingMessage);
}

export function saveBookingMessage(message: BookingMessage, scope: string): void {
  const key = storageKey(scope);
  const messages = readBookingMessages(scope);
  if (messages.some((entry) => entry.id === message.id)) return;
  window.localStorage.setItem(key, JSON.stringify([message, ...messages].slice(0, MAX_MESSAGES)));
}

export function redirectToBookingMessage(input: BookingMessageInput): void {
  const { scope, ...details } = input;
  const id = `${input.status}:${input.reference || crypto.randomUUID()}`;
  const message: BookingMessage = { ...details, id, createdAt: new Date().toISOString() };

  try {
    saveBookingMessage(message, scope);
  } catch (error) {
    console.error("Could not save the booking message.", error);
  }

  const params = new URLSearchParams({ outcome: message.status, messageId: message.id });
  window.location.assign(`/Account/messages?${params.toString()}`);
}
