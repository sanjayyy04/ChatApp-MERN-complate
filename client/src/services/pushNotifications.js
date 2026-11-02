import axios from "axios";
import { API_URL } from "../api";

let cachedVapidKey = null;

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const isPushSupported = () => (
  typeof window !== "undefined"
  && "serviceWorker" in navigator
  && "PushManager" in window
  && "Notification" in window
);

const fetchVapidPublicKey = async () => {
  if (cachedVapidKey) return cachedVapidKey;
  const response = await axios.get(`${API_URL}/api/push/vapid-public-key`);
  cachedVapidKey = response.data?.publicKey || null;
  return cachedVapidKey;
};

const getServiceWorkerRegistration = async () => {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.ready;
};

export const getPushPermission = () => {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
};

export const unsubscribePushOnServer = async (subscription) => {
  if (!subscription?.endpoint) return;
  await axios.delete(`${API_URL}/api/push/subscribe`, {
    withCredentials: true,
    data: { endpoint: subscription.endpoint },
  });
};

export const syncPushSubscription = async ({ requestPermission = false } = {}) => {
  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported" };
  }

  let permission = Notification.permission;
  if (permission === "default" && requestPermission) {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return { ok: false, reason: permission };
  }

  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) {
    return { ok: false, reason: "not-configured" };
  }

  const registration = await getServiceWorkerRegistration();
  if (!registration?.pushManager) {
    return { ok: false, reason: "no-sw" };
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await axios.post(
    `${API_URL}/api/push/subscribe`,
    { subscription: subscription.toJSON() },
    { withCredentials: true },
  );

  return { ok: true, subscription };
};

export const disablePushOnThisDevice = async () => {
  if (!isPushSupported()) return;
  const registration = await getServiceWorkerRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (subscription) {
    await unsubscribePushOnServer(subscription).catch(() => {});
    await subscription.unsubscribe().catch(() => {});
  }
};

export const clearCachedVapidKey = () => {
  cachedVapidKey = null;
};
