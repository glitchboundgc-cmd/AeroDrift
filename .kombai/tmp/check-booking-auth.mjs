const base = "http://localhost:3000";
const endpoints = [
  ["/api/duffel/order", { offerId: "off_test", amount: 1 }],
  ["/api/stripe/create-session", { draft: { offerId: "off_test", passengers: [{}], amount: 1 } }],
  ["/api/paypal/create-order", { amount: 1, currency: "USD" }],
  ["/api/paypal/capture-order", { orderId: "test" }],
  ["/api/stripe/complete", { sessionId: "cs_test" }],
];

for (const [path, body] of endpoints) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  console.log(path, response.status, text.slice(0, 120));
}

for (const path of ["/Login?callbackUrl=%2F%3FresumeBooking%3D1", "/"]) {
  const response = await fetch(base + path);
  console.log(path, response.status, response.url);
}
