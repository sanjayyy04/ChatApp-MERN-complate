const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const GoogleAuthChallenge = require("../models/googleAuthChallengeModel");
const User = require("../models/userModel");
const { validateEmail } = require("../utils/authValidation");
const GOOGLE_NONCE_TTL_MS = 5 * 60 * 1000;

const hashNonce = (nonce) => crypto.createHash("sha256").update(nonce).digest("hex");

const issueGoogleAuthNonce = async (challengeModel = GoogleAuthChallenge) => {
    if (!process.env.GOOGLE_CLIENT_ID) throw new Error("Google OAuth client is not configured.");
    const nonce = crypto.randomBytes(32).toString("base64url");
    await challengeModel.create({
        nonceHash: hashNonce(nonce),
        expiresAt: new Date(Date.now() + GOOGLE_NONCE_TTL_MS),
    });
    return nonce;
};

const consumeGoogleAuthNonce = async (nonce, challengeModel = GoogleAuthChallenge) => {
    const challenge = await challengeModel.findOneAndDelete({
        nonceHash: hashNonce(nonce),
        expiresAt: { $gt: new Date() },
    });
    return Boolean(challenge);
};

const invalidIdentity = () => {
    const error = new Error("Google identity token is invalid.");
    error.code = "GOOGLE_IDENTITY_INVALID";
    return error;
};

const accountConflict = () => {
    const error = new Error("Google identity is already linked to another account.");
    error.code = "GOOGLE_ACCOUNT_CONFLICT";
    return error;
};

const verifyGoogleIdentityToken = async (idToken, expectedNonce) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error("Google OAuth client is not configured.");

    try {
        const ticket = await new OAuth2Client(clientId).verifyIdToken({
            idToken,
            audience: clientId,
        });
        const payload = ticket.getPayload();
        const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
        const now = Math.floor(Date.now() / 1000);
        const audiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
        const email = String(payload?.email || "").trim().toLowerCase();

        if (
            !payload?.sub
            || !validIssuers.includes(payload.iss)
            || !audiences.includes(clientId)
            || (payload.azp && payload.azp !== clientId)
            || !Number.isFinite(payload.exp)
            || payload.exp <= now
            || payload.email_verified !== true
            || payload.nonce !== expectedNonce
            || validateEmail(email)
        ) {
            throw invalidIdentity();
        }

        return {
            sub: String(payload.sub),
            email,
            name: String(payload.name || "").trim().slice(0, 100),
            picture: typeof payload.picture === "string" ? payload.picture : "",
        };
    } catch (error) {
        if (error.code === "GOOGLE_IDENTITY_INVALID") throw error;
        throw invalidIdentity();
    }
};

const makeGoogleUsername = (email, subject) => {
    const localPart = email.split("@")[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "_")
        .replace(/^_+|_+$/g, "");
    const base = (localPart || "google_user").slice(0, 17).replace(/_+$/g, "") || "google_user";
    const suffix = crypto.createHash("sha256").update(subject).digest("hex").slice(0, 12);
    return `${base}_${suffix}`.slice(0, 30);
};

const linkVerifiedGoogleIdentity = async (user, subject, userModel = User) => {
    if (user.googleId && user.googleId !== subject) throw accountConflict();
    const linkedUser = await userModel.findOneAndUpdate(
        {
            _id: user._id,
            $or: [
                { googleId: { $exists: false } },
                { googleId: null },
                { googleId: subject },
            ],
        },
        { $set: { googleId: subject, emailVerified: true, verificationRequired: false } },
        { new: true },
    );
    if (!linkedUser) throw accountConflict();
    return linkedUser;
};

const resolveGoogleAccount = async (identity, userModel = User) => {
    const linkedAccount = await userModel.findOne({ googleId: identity.sub });
    if (linkedAccount) return linkedAccount;

    const existingAccount = await userModel.findOne({ email: identity.email }).select("+googleId");
    if (existingAccount) {
        return linkVerifiedGoogleIdentity(existingAccount, identity.sub, userModel);
    }

    try {
        return await userModel.create({
            userName: makeGoogleUsername(identity.email, identity.sub),
            name: identity.name || identity.email.split("@")[0],
            email: identity.email,
            emailVerified: true,
            verificationRequired: false,
            googleId: identity.sub,
            ...(identity.picture.startsWith("https://") ? { avatar: identity.picture } : {}),
        });
    } catch (error) {
        if (error.code !== 11000) throw error;

        const concurrentlyLinked = await userModel.findOne({ googleId: identity.sub });
        if (concurrentlyLinked) return concurrentlyLinked;

        const concurrentEmailAccount = await userModel.findOne({ email: identity.email }).select("+googleId");
        if (concurrentEmailAccount) {
            return linkVerifiedGoogleIdentity(concurrentEmailAccount, identity.sub, userModel);
        }
        throw error;
    }
};

module.exports = {
    issueGoogleAuthNonce,
    consumeGoogleAuthNonce,
    verifyGoogleIdentityToken,
    resolveGoogleAccount,
};
