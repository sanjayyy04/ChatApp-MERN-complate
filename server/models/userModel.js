const mongoose = require("mongoose");

const pushSubscriptionSchema = new mongoose.Schema({
    endpoint: { type: String, required: true },
    keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true },
    },
    userAgent: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
}, { _id: true });

const notificationPreferencesSchema = new mongoose.Schema({
    emailSecurityAlerts: { type: Boolean, default: true },
    emailLoginAlerts: { type: Boolean, default: true },
    emailUnreadMessages: { type: Boolean, default: false },
    pushMessages: { type: Boolean, default: true },
}, { _id: false });

const userSchema = new mongoose.Schema({
    userName: {
        type: String,
        required: true,
        unique: true,
        trim: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
    },
    /** Legacy numeric phone — kept for backward compatibility */
    phone: {
        type: Number,
    },
    countryCode: {
        type: String,
        default: "91",
        trim: true,
    },
    phoneE164: {
        type: String,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
    },
    password: {
        type: String,
        select: false,
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true,
        select: false,
    },
    emailVerified: {
        type: Boolean,
        default: false,
    },
    phoneVerified: {
        type: Boolean,
        default: false,
    },
    /** When false, legacy account — skip verification gate until next credential reset */
    verificationRequired: {
        type: Boolean,
        default: true,
    },
    emailVerificationTokenHash: { type: String, default: null },
    emailVerificationExpires: { type: Date, default: null },
    sessionVersion: { type: Number, default: 0 },
    lastUnreadEmailSentAt: { type: Date, default: null },
    unreadEmailDigest: {
        pendingCount: { type: Number, default: 0 },
        senderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        flushAfter: { type: Date, default: null },
    },
    notificationPreferences: {
        type: notificationPreferencesSchema,
        default: () => ({}),
    },
    pushSubscriptions: {
        type: [pushSubscriptionSchema],
        default: [],
    },
    bio: {
        type: String,
        default: "",
        maxlength: 280,
    },
    avatar: {
        type: String,
        default: "",
    },
    coverImage: {
        type: String,
        default: "",
    },
    /** JWK JSON (public key only) for 1:1 E2EE */
    e2eePublicKeyJwk: {
        type: String,
        default: "",
    },
}, {
    timestamps: true,
});

userSchema.index({ phoneE164: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("User", userSchema);
