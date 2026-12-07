export type BookingDocument = {
  url?: string;
  download_url?: string;
  type?: string;
  name?: string;
};

export function parseBookingDocuments(value: string | null | undefined): BookingDocument[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((document): document is Record<string, unknown> => Boolean(document) && typeof document === "object")
      .map((document) => ({
        url: typeof document.url === "string" ? document.url : undefined,
        download_url: typeof document.download_url === "string" ? document.download_url : undefined,
        type: typeof document.type === "string" ? document.type : undefined,
        name: typeof document.name === "string" ? document.name : undefined,
      }))
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function getOfficialDocumentUrl(documents: BookingDocument[]): string | null {
  const document = documents.find((item) => item.url || item.download_url);
  return document?.url || document?.download_url || null;
}
