self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: "AeroDrift", body: "Your flight reminder is ready." };
  }
  event.waitUntil(self.registration.showNotification(data.title || "AeroDrift", {
    body: data.body || "Your flight reminder is ready.",
    icon: "/plane-boarding.jpg",
    tag: data.tag || "aerodrift-flight-reminder",
    data: { url: data.url || "/Account/bookings" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requestedTarget = new URL(event.notification.data?.url || "/Account/bookings", self.location.origin);
  const target = requestedTarget.origin === self.location.origin
    ? requestedTarget.href
    : new URL("/Account/bookings", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url === target);
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  }));
});
