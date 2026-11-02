const {
    getVapidPublicKey,
    upsertPushSubscription,
    removePushSubscriptionByEndpoint,
} = require("../services/pushNotificationService");

const getVapidPublicKeyController = (req, res) => {
    const publicKey = getVapidPublicKey();
    if (!publicKey) {
        return res.status(503).json({
            message: "Push notifications are not configured on this server.",
        });
    }
    return res.json({ publicKey });
};

const subscribePushController = async (req, res) => {
    try {
        const subscription = req.body?.subscription || req.body;
        await upsertPushSubscription(
            req.user._id,
            subscription,
            req.headers["user-agent"],
        );
        return res.status(201).json({ message: "Push subscription saved." });
    } catch (error) {
        return res.status(400).json({
            message: error.message || "Could not save push subscription.",
        });
    }
};

const unsubscribePushController = async (req, res) => {
    try {
        const endpoint = req.body?.endpoint || req.body?.subscription?.endpoint;
        if (!endpoint) {
            return res.status(400).json({ message: "Subscription endpoint is required." });
        }
        await removePushSubscriptionByEndpoint(req.user._id, endpoint);
        return res.json({ message: "Push subscription removed." });
    } catch (error) {
        return res.status(500).json({ message: "Could not remove push subscription." });
    }
};

module.exports = {
    getVapidPublicKeyController,
    subscribePushController,
    unsubscribePushController,
};
