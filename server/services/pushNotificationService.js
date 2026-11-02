const webpush = require("web-push");
const User = require("../models/userModel");
const { isUserOnline } = require("../utils/realtime");

const MAX_SUBSCRIPTIONS_PER_USER = 8;

let vapidReady = false;

const ensureVapid = () => {
    if (vapidReady) return true;
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return false;
    const subject = process.env.VAPID_SUBJECT || "mailto:support@chatme.local";
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidReady = true;
    return true;
};

const getVapidPublicKey = () => (ensureVapid() ? process.env.VAPID_PUBLIC_KEY : null);

const buildAppUrl = (path) => {
    const base = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "");
    const normalized = path.startsWith("/") ? path : `/${path}`;
    return `${base}${normalized}`;
};

const buildMessagePreview = (message) => {
    if (message?.isEncrypted) return "New encrypted message";
    const type = message?.messageType || "text";
    if (type === "image") return "Sent a photo";
    if (type === "video") return "Sent a video";
    if (type === "file") return "Sent a file";
    const text = String(message?.text || "").trim();
    if (!text) return "New message";
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
};

const removeSubscription = async (userId, subscriptionId) => {
    if (!subscriptionId) return;
    await User.updateOne(
        { _id: userId },
        { $pull: { pushSubscriptions: { _id: subscriptionId } } },
    );
};

const sendToSubscription = async (userId, sub, payload) => {
    try {
        await webpush.sendNotification(
            {
                endpoint: sub.endpoint,
                keys: {
                    p256dh: sub.keys.p256dh,
                    auth: sub.keys.auth,
                },
            },
            JSON.stringify(payload),
        );
        return true;
    } catch (error) {
        const status = error.statusCode || error.status;
        if (status === 404 || status === 410) {
            await removeSubscription(userId, sub._id);
        }
        return false;
    }
};

const sendPushToUser = async (userId, payload) => {
    if (!ensureVapid()) return;
    const key = String(userId);
    if (isUserOnline(key)) return;

    const recipient = await User.findById(key).select("notificationPreferences pushSubscriptions");
    if (!recipient) return;
    if (recipient.notificationPreferences?.pushMessages === false) return;

    const subs = recipient.pushSubscriptions || [];
    if (!subs.length) return;

    const icon = buildAppUrl("/pwa-icon.svg");
    const body = { icon, ...payload };

    await Promise.all(subs.map((sub) => sendToSubscription(key, sub, body)));
};

const queueDirectMessagePush = async (receiverId, senderId, message) => {
    const receiverKey = String(receiverId);
    const senderKey = String(senderId);
    if (receiverKey === senderKey) return;
    if (isUserOnline(receiverKey)) return;

    const sender = await User.findById(senderKey).select("name userName");
    const title = sender?.name || sender?.userName || "ChatMe";
    const preview = buildMessagePreview(message);

    await sendPushToUser(receiverKey, {
        title,
        body: preview,
        tag: `dm:${senderKey}`,
        url: buildAppUrl(`/chats?peer=${encodeURIComponent(senderKey)}`),
    });
};

const queueGroupMessagePush = async ({ memberIds, senderId, groupId, groupName, message }) => {
    if (!ensureVapid()) return;
    const senderKey = String(senderId);
    const groupKey = String(groupId);
    const sender = await User.findById(senderKey).select("name userName");
    const senderLabel = sender?.name || sender?.userName || "Someone";
    const preview = buildMessagePreview(message);
    const title = groupName ? `${groupName}` : "Group chat";
    const body = `${senderLabel}: ${preview}`;

    const targets = (memberIds || [])
        .map(String)
        .filter((id) => id && id !== senderKey);

    await Promise.all(
        targets.map((memberId) => sendPushToUser(memberId, {
            title,
            body,
            tag: `group:${groupKey}`,
            url: buildAppUrl(`/groups?group=${encodeURIComponent(groupKey)}`),
        })),
    );
};

const upsertPushSubscription = async (userId, subscription, userAgent = "") => {
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
        throw new Error("Invalid push subscription.");
    }

    await User.updateOne(
        { _id: userId },
        { $pull: { pushSubscriptions: { endpoint } } },
    );

    const doc = await User.findById(userId).select("pushSubscriptions");
    const count = doc?.pushSubscriptions?.length || 0;
    if (count >= MAX_SUBSCRIPTIONS_PER_USER) {
        const oldest = doc.pushSubscriptions[0];
        if (oldest?._id) {
            await User.updateOne(
                { _id: userId },
                { $pull: { pushSubscriptions: { _id: oldest._id } } },
            );
        }
    }

    await User.updateOne(
        { _id: userId },
        {
            $push: {
                pushSubscriptions: {
                    endpoint,
                    keys: { p256dh, auth },
                    userAgent: String(userAgent).slice(0, 512),
                },
            },
        },
    );
};

const removePushSubscriptionByEndpoint = async (userId, endpoint) => {
    if (!endpoint) return;
    await User.updateOne(
        { _id: userId },
        { $pull: { pushSubscriptions: { endpoint } } },
    );
};

module.exports = {
    getVapidPublicKey,
    ensureVapid,
    queueDirectMessagePush,
    queueGroupMessagePush,
    upsertPushSubscription,
    removePushSubscriptionByEndpoint,
};
