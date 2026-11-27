const mongoose = require("mongoose");

const googleAuthChallengeSchema = new mongoose.Schema({
    nonceHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.model("GoogleAuthChallenge", googleAuthChallengeSchema);
