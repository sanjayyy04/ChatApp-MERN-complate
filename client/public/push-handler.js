/* ChatMe — Web Push handlers (imported by the PWA service worker). */

const parsePushPayload = (event) => {
  const fallback = {
    title: "ChatMe",
    body: "New message",
    url: self.registration.scope,
    icon: "chatme-logo-icon.svg",
    tag: "chatme-message",
  };
  if (!event.data) return fallback;
  try {
    const parsed = event.data.json();
    return { ...fallback, ...parsed };
  } catch {
    try {
      return { ...fallback, body: event.data.text() };
    } catch {
      return fallback;
    }
  }
};

const resolveIconUrl = (icon) => {
  if (!icon) return new URL("chatme-logo-icon.svg", self.registration.scope).href;
  if (/^https?:\/\//i.test(icon)) return icon;
  return new URL(icon.replace(/^\//, ""), self.registration.scope).href;
};

self.addEventListener("push", (event) => {
  const data = parsePushPayload(event);
  const title = data.title || "ChatMe";
  const options = {
    body: data.body || "New message",
    icon: resolveIconUrl(data.icon),
    badge: resolveIconUrl(data.icon),
    tag: data.tag || "chatme-message",
    renotify: true,
    data: { url: data.url || self.registration.scope },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || self.registration.scope;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (!client.url.startsWith(self.registration.scope)) continue;
        if ("focus" in client) {
          client.postMessage({ type: "CHATME_PUSH_NAV", url: targetUrl });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
