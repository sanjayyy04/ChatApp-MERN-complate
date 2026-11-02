import { emitSocket } from "./socket";

export const getOutboundDeliveryState = (message) => {
  if (message?.readAt) return "read";
  if (message?.deliveredAt) return "delivered";
  return "sent";
};

export const ackMessagesDelivered = (messageIds) => {
  const ids = [...new Set((messageIds || []).map(String).filter(Boolean))];
  if (!ids.length) return;
  emitSocket("message:delivered", { messageIds: ids });
};

export const ackConversationRead = (peerId, messageIds) => {
  if (!peerId) return;
  const ids = [...new Set((messageIds || []).map(String).filter(Boolean))];
  emitSocket("message:read", { peerId: String(peerId), messageIds: ids });
};

export const collectDeliveryAcks = (messages, myUserId, { markRead = false, peerId } = {}) => {
  const myKey = String(myUserId);
  const toDeliver = [];
  const toRead = [];

  messages.forEach((message) => {
    if (String(message.sender) === myKey) return;
    if (!message.deliveredAt && message._id) {
      toDeliver.push(String(message._id));
    }
    if (markRead && peerId && String(message.sender) === String(peerId) && !message.readAt && message._id) {
      toRead.push(String(message._id));
    }
  });

  if (toDeliver.length) ackMessagesDelivered(toDeliver);
  if (toRead.length) ackConversationRead(peerId, toRead);
};

export const applyMessageStatusUpdates = (messages, updates) => {
  if (!updates?.length) return messages;
  const patchById = new Map(updates.map((item) => [String(item.messageId), item]));
  return messages.map((message) => {
    const patch = patchById.get(String(message._id));
    if (!patch) return message;
    return {
      ...message,
      deliveredAt: patch.deliveredAt || message.deliveredAt,
      readAt: patch.readAt || message.readAt,
    };
  });
};

export const patchMessageStatuses = (messages, patch) => (
  messages.map((message) => (
    String(message._id) === String(patch.messageId)
      ? {
        ...message,
        deliveredAt: patch.deliveredAt || message.deliveredAt,
        readAt: patch.readAt || message.readAt,
      }
      : message
  ))
);
