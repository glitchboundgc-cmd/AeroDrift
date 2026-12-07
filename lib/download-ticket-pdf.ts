import type { TicketPdfData } from "./ticket-types";

export async function downloadTicketPdf(ticket: TicketPdfData) {
  const response = await fetch("/api/ticket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(ticket),
  });

  if (!response.ok) {
    let message = "The ticket PDF could not be generated.";
    try {
      const body = await response.json() as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep the default message when the response is not JSON.
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const filename = `aerodrift-${ticket.bookingReference.replace(/[^A-Za-z0-9_-]/g, "") || "ticket"}.pdf`;
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
