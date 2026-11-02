const Message = require("../models/messageModel");
const { areFriends } = require("./chat");
const { queueUnreadMessageEmail } = require("../services/unreadEmailNotificationService");
const { queueDirectMessagePush } = require("../services/pushNotificationService");

let ioRef = null;

const setMessageIo = (io) => {
    ioRef = io;
};

const broadcastMessage = (message) => {
    if (!ioRef || !message) return;
    const senderRoom = `user:${String(message.sender)}`;
    const receiverRoom = `user:${String(message.receiver)}`;
    ioRef.to(senderRoom).emit("message:new", message);
    ioRef.to(receiverRoom).emit("message:new", message);
};

const broadcastMessageDeleted = ({ messageId, sender, receiver }) => {
    if (!ioRef || !messageId) return;
    const payload = { messageId: String(messageId), scope: "everyone" };
    ioRef.to(`user:${sender}`).emit("message:deleted", payload);
    ioRef.to(`user:${receiver}`).emit("message:deleted", payload);
};

const createTextMessage = async (senderId, receiverId, text, options = {}) => {
    const isEncrypted = Boolean(options.isEncrypted);
    const payload = isEncrypted ? String(text || "") : String(text || "").trim();
    if (!payload || !receiverId) {
        throw new Error("A recipient and message are required.");
    }
    if (!(await areFriends(senderId, receiverId))) {
        throw new Error("You can only chat with accepted friends.");
    }
    const doc = await Message.create({
        sender: senderId,
        receiver: receiverId,
        text: payload,
        messageType: "text",
        isEncrypted,
    });
    queueUnreadMessageEmail(String(receiverId), String(senderId)).catch(() => {});
    queueDirectMessagePush(receiverId, senderId, doc).catch(() => {});
    return doc;
};

module.exports = { setMessageIo, broadcastMessage, broadcastMessageDeleted, createTextMessage };
