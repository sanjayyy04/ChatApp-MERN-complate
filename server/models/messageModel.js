const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, trim: true, maxlength: 8000, default: "" },
    isEncrypted: { type: Boolean, default: false },
    messageType: { type: String, enum: ["text", "image", "video", "file"], default: "text" },
    attachmentUrl: { type: String, default: "" },
    attachmentName: { type: String, default: "" },
    attachmentMime: { type: String, default: "" },
    deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    deliveredAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
}, { timestamps: true });

messageSchema.pre("validate", function validateContent() {
    if (this.isEncrypted && this.messageType === "text" && this.text?.trim()) {
        return;
    }
    if (this.isEncrypted && this.attachmentUrl) {
        return;
    }
    const hasText = Boolean(this.text?.trim());
    const hasAttachment = Boolean(this.attachmentUrl);
    if (!hasText && !hasAttachment) {
        this.invalidate("text", "Message must include text or an attachment.");
    }
});

messageSchema.index({ sender: 1, receiver: 1, createdAt: 1 });
messageSchema.index({ sender: 1, createdAt: -1 });
messageSchema.index({ receiver: 1, createdAt: -1 });
module.exports = mongoose.model("Message", messageSchema);
