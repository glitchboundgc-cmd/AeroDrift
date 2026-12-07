/** AeroDrift ticket copies stay valid through the departure date and expire at midnight after it. */
export function getTicketExpiryDate(departureDate?: string | null): string | undefined {
  if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) return undefined;

  const [year, month, day] = departureDate.split("-").map(Number);
  const departure = new Date(Date.UTC(year, month - 1, day));
  if (
    departure.getUTCFullYear() !== year
    || departure.getUTCMonth() !== month - 1
    || departure.getUTCDate() !== day
  ) {
    return undefined;
  }

  departure.setUTCDate(departure.getUTCDate() + 1);
  return departure.toISOString().slice(0, 10);
}
