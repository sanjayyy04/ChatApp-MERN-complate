import { emitSocket } from "./socket";

export const getGroupOutboundDeliveryState = (message, senderId, memberCount) => {
  const fromId = String(message.sender?._id || message.sender);
  if (fromId !== String(senderId)) return null;
  const recipients = Math.max(0, Number(memberCount) - 1);
  if (recipients <= 0) return "sent";

  const receipts = (message.receipts || []).filter(
    (item) => String(item.user?._id || item.user) !== fromId,
  );
  const delivered = receipts.filter((item) => item.deliveredAt).length;
  const read = receipts.filter((item) => item.readAt).length;
  if (read >= recipients) return "read";
  if (delivered >= recipients) return "delivered";
  return "sent";
};

export const ackGroupMessagesDelivered = (groupId, messageIds) => {
  const ids = [...new Set((messageIds || []).map(String).filter(Boolean))];
  if (!groupId || !ids.length) return;
  emitSocket("group:message:delivered", { groupId: String(groupId), messageIds: ids });
};

export const ackGroupMessagesRead = (groupId, messageIds) => {
  if (!groupId) return;
  const ids = [...new Set((messageIds || []).map(String).filter(Boolean))];
  emitSocket("group:message:read", { groupId: String(groupId), messageIds: ids });
};

export const collectGroupDeliveryAcks = (messages, myUserId, groupId, { markRead = false } = {}) => {
  const myKey = String(myUserId);
  const toDeliver = [];
  const toRead = [];

  messages.forEach((message) => {
    const senderId = String(message.sender?._id || message.sender);
    if (senderId === myKey) return;
    const receipt = (message.receipts || []).find(
      (item) => String(item.user?._id || item.user) === myKey,
    );
    if (!receipt?.deliveredAt && message._id) {
      toDeliver.push(String(message._id));
    }
    if (markRead && !receipt?.readAt && message._id) {
      toRead.push(String(message._id));
    }
  });

  if (toDeliver.length) ackGroupMessagesDelivered(groupId, toDeliver);
  if (toRead.length) ackGroupMessagesRead(groupId, toRead);
};

export const applyGroupMessageStatusUpdates = (messages, updates) => {
  if (!updates?.length) return messages;
  return messages.map((message) => {
    const patches = updates.filter((item) => String(item.messageId) === String(message._id));
    if (!patches.length) return message;
    const receipts = [...(message.receipts || [])];
    patches.forEach((patch) => {
      const userId = String(patch.userId);
      const index = receipts.findIndex((item) => String(item.user?._id || item.user) === userId);
      if (index >= 0) {
        receipts[index] = {
          ...receipts[index],
          deliveredAt: patch.deliveredAt || receipts[index].deliveredAt,
          readAt: patch.readAt || receipts[index].readAt,
        };
      } else {
        receipts.push({
          user: patch.userId,
          deliveredAt: patch.deliveredAt || null,
          readAt: patch.readAt || null,
        });
      }
    });
    return { ...message, receipts };
  });
};
