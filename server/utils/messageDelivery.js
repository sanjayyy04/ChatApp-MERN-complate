const mongoose = require("mongoose");
const Message = require("../models/messageModel");
const { areFriends } = require("./chat");

let ioRef = null;

const setDeliveryIo = (io) => {
    ioRef = io;
};

const emitStatusToSender = (senderId, updates) => {
    if (!ioRef || !updates?.length) return;
    ioRef.to(`user:${String(senderId)}`).emit("message:status", { updates });
};

const normalizeIds = (messageIds) => (
    [...new Set((messageIds || []).map(String).filter((id) => mongoose.isValidObjectId(id)))]
);

const markMessagesDelivered = async (receiverId, messageIds) => {
    const ids = normalizeIds(messageIds);
    if (!ids.length) return [];

    const now = new Date();
    const messages = await Message.find({
        _id: { $in: ids },
        receiver: receiverId,
        deliveredAt: null,
    }).select("_id sender receiver deliveredAt readAt");

    if (!messages.length) return [];

    await Message.updateMany(
        { _id: { $in: messages.map((m) => m._id) } },
        { $set: { deliveredAt: now } },
    );

    const bySender = new Map();
    messages.forEach((message) => {
        const senderKey = String(message.sender);
        if (!bySender.has(senderKey)) bySender.set(senderKey, []);
        bySender.get(senderKey).push({
            messageId: String(message._id),
            deliveredAt: now,
            readAt: message.readAt,
        });
    });

    bySender.forEach((updates, senderId) => {
        emitStatusToSender(senderId, updates);
    });

    return messages.map((m) => String(m._id));
};

const markConversationRead = async (readerId, peerId, messageIds) => {
    if (!mongoose.isValidObjectId(peerId)) {
        throw new Error("Invalid conversation.");
    }
    if (!(await areFriends(readerId, peerId))) {
        throw new Error("You can only update chats with accepted friends.");
    }

    const ids = normalizeIds(messageIds);
    const now = new Date();
    const filter = {
        receiver: readerId,
        sender: peerId,
        readAt: null,
    };
    if (ids.length) {
        filter._id = { $in: ids };
    }

    const messages = await Message.find(filter).select("_id sender deliveredAt readAt");
    if (!messages.length) return [];

    const updateFields = { readAt: now };
    const undeliveredIds = messages.filter((m) => !m.deliveredAt).map((m) => m._id);
    if (undeliveredIds.length) {
        await Message.updateMany(
            { _id: { $in: messages.map((m) => m._id) } },
            { $set: { readAt: now, deliveredAt: now } },
        );
    } else {
        await Message.updateMany(
            { _id: { $in: messages.map((m) => m._id) } },
            { $set: updateFields },
        );
    }

    const senderId = String(peerId);
    const updates = messages.map((message) => ({
        messageId: String(message._id),
        deliveredAt: message.deliveredAt || now,
        readAt: now,
    }));
    emitStatusToSender(senderId, updates);

    return messages.map((m) => String(m._id));
};

module.exports = {
    setDeliveryIo,
    markMessagesDelivered,
    markConversationRead,
};
