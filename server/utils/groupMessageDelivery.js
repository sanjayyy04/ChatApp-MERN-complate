const mongoose = require("mongoose");
const GroupMessage = require("../models/groupMessageModel");
const Group = require("../models/groupModel");
const { getGroupIfMember } = require("./groupChat");

let ioRef = null;

const setGroupDeliveryIo = (io) => {
    ioRef = io;
};

const normalizeIds = (messageIds) => (
    [...new Set((messageIds || []).map(String).filter((id) => mongoose.isValidObjectId(id)))]
);

const upsertReceipt = (message, userId, patch) => {
    if (!message.receipts) message.receipts = [];
    const key = String(userId);
    const existing = message.receipts.find((item) => String(item.user) === key);
    if (existing) {
        if (patch.deliveredAt && !existing.deliveredAt) existing.deliveredAt = patch.deliveredAt;
        if (patch.readAt && !existing.readAt) existing.readAt = patch.readAt;
        if (patch.readAt && !existing.deliveredAt) existing.deliveredAt = patch.readAt;
        return;
    }
    message.receipts.push({
        user: userId,
        deliveredAt: patch.deliveredAt || patch.readAt || null,
        readAt: patch.readAt || null,
    });
};

const buildStatusUpdates = (message, userId, patch) => ([{
    messageId: String(message._id),
    groupId: String(message.group),
    userId: String(userId),
    deliveredAt: patch.deliveredAt || null,
    readAt: patch.readAt || null,
}]);

const emitGroupStatus = (senderId, groupId, updates) => {
    if (!ioRef || !updates?.length) return;
    const payload = { groupId: String(groupId), updates };
    const senderKey = String(senderId?._id || senderId);
    ioRef.to(`user:${senderKey}`).emit("group:message:status", payload);
    ioRef.to(`group:${String(groupId)}`).emit("group:message:status", payload);
};

const markGroupMessagesDelivered = async (userId, groupId, messageIds) => {
    const group = await getGroupIfMember(groupId, userId);
    if (!group) throw new Error("Group not found.");

    const ids = normalizeIds(messageIds);
    if (!ids.length) return [];

    const now = new Date();
    const messages = await GroupMessage.find({
        _id: { $in: ids },
        group: groupId,
        sender: { $ne: userId },
    });

    for (const message of messages) {
        if (!message.receipts) message.receipts = [];
        const already = message.receipts.find(
            (item) => String(item.user) === String(userId) && item.deliveredAt,
        );
        if (already) continue;

        upsertReceipt(message, userId, { deliveredAt: now });
        await message.save();
        const senderKey = message.sender?._id || message.sender;
        emitGroupStatus(senderKey, message.group, buildStatusUpdates(message, userId, { deliveredAt: now }));
    }

    return ids;
};

const markGroupMessagesRead = async (userId, groupId, messageIds) => {
    const group = await getGroupIfMember(groupId, userId);
    if (!group) throw new Error("Group not found.");

    const ids = normalizeIds(messageIds);
    const now = new Date();
    const filter = {
        group: groupId,
        sender: { $ne: userId },
    };
    if (ids.length) filter._id = { $in: ids };

    const messages = await GroupMessage.find(filter);
    for (const message of messages) {
        if (!message.receipts) message.receipts = [];
        const receipt = message.receipts.find((item) => String(item.user) === String(userId));
        if (receipt?.readAt) continue;

        upsertReceipt(message, userId, { deliveredAt: now, readAt: now });
        await message.save();
        const senderKey = message.sender?._id || message.sender;
        emitGroupStatus(
            senderKey,
            message.group,
            buildStatusUpdates(message, userId, { deliveredAt: now, readAt: now }),
        );
    }
};

module.exports = {
    setGroupDeliveryIo,
    markGroupMessagesDelivered,
    markGroupMessagesRead,
};
