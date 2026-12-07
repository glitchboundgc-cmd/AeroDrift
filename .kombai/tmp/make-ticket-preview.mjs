import fs from "node:fs/promises";

const body = {
  bookingReference: "AD7K2P9Q",
  orderId: "ord_preview",
  airline: "AeroDrift Air",
  flightNumber: "AD 214",
  route: "Entebbe (EBB) -> Nairobi (NBO)",
  originCity: "Entebbe",
  destinationCity: "Nairobi",
  departureDate: "2026-12-18",
  departureTime: "09:15",
  arrivalTime: "10:35",
  terminal: "2",
  gate: "B07",
  boardingTime: "08:30",
  travelClass: "Economy",
  passengers: [
    { name: "Mr Daniel Okello", email: "daniel@example.com" },
    { name: "Ms Aisha Nakato", email: "aisha@example.com" },
  ],
  seats: [
    { designator: "12A", passengerIndex: 0 },
    { designator: "12B", passengerIndex: 1 },
  ],
  bags: [{ name: "Checked bag", quantity: 2 }],
  amount: 486.4,
  currency: "USD",
  paymentProvider: "Stripe",
  issuedAt: "2026-12-05",
};

const response = await fetch("http://localhost:3000/api/ticket", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

if (!response.ok) {
  console.error(response.status, await response.text());
  process.exit(1);
}

const buffer = Buffer.from(await response.arrayBuffer());
await fs.writeFile(".kombai/tmp/ticket-preview.pdf", buffer);
console.log(`wrote ${buffer.length} bytes`);
