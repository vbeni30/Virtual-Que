self.addEventListener("push", (event) => {
  let payload = { title: "Virtual Queue", body: "", ticketId: "", url: "/" };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }

  const ticketId = payload.ticketId || "virtual-queue";

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      requireInteraction: true,
      vibrate: [300, 100, 300, 100, 300],
      tag: ticketId,
      renotify: true,
      data: { url: payload.url, ticketId },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  const ticketId = event.notification.data?.ticketId;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      if (ticketId) {
        for (const client of clientList) {
          if (client.url.includes(ticketId) && "focus" in client) {
            return client.focus();
          }
        }
      }
      if (self.clients.openWindow) {
        const absolute =
          url.startsWith("http") ? url : new URL(url, self.location.origin).href;
        return self.clients.openWindow(absolute);
      }
    }),
  );
});