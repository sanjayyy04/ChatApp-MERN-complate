const bcrypt = require("bcrypt");
const User = require("../models/userModel");
const { normalizePhone, normalizeLoginIdentifier } = require("../utils/phoneNormalize");
const { hitRateLimit } = require("../utils/rateLimitStore");
const { getClientIp, sendTooMany } = require("../middleware/authRateLimit");
const { validateEmail, validatePassword, validateUserName } = require("../utils/authValidation");
const googleAuthService = require("../services/googleAuthService");
const {
    signSessionToken,
    setSessionCookie,
} = require("../services/authSessionService");

const genericAuthError = () => ({ message: "Invalid credentials." });

const recordFailedLogin = (req, loginId) => {
    const ip = getClientIp(req);
    const idPart = loginId?.value ? String(loginId.value).slice(0, 120) : "unknown";
    return hitRateLimit(`auth-login-fail:${ip}:${idPart}`, {
        windowMs: 15 * 60 * 1000,
        max: 8,
    });
};

const register = async (req, res) => {
    try {
        const { userName, name, email, password, phone, countryCode } = req.body;

        const userNameErr = validateUserName(userName);
        if (userNameErr) {
            return res.status(400).json({ message: userNameErr });
        }
        if (!name?.trim()) {
            return res.status(400).json({ message: "Full name is required." });
        }
        const emailErr = validateEmail(email);
        if (emailErr) {
            return res.status(400).json({ message: emailErr });
        }
        const passwordErr = validatePassword(password);
        if (passwordErr) {
            return res.status(400).json({ message: passwordErr });
        }
        if (!phone) {
            return res.status(400).json({ message: "Mobile number is required." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const phoneE164 = normalizePhone(countryCode || "91", phone);
        if (!phoneE164) {
            return res.status(400).json({ message: "Enter a valid mobile number with country code." });
        }

        const duplicate = await User.findOne({
            $or: [
                { email: normalizedEmail },
                { userName: userName.trim() },
                { phoneE164 },
            ],
        });
        if (duplicate) {
            return res.status(409).json({ message: "An account with these details may already exist." });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const numericPhone = Number(String(phone).replace(/\D/g, "").slice(-15)) || 0;

        const newUser = await User.create({
            userName: userName.trim(),
            name: name.trim(),
            email: normalizedEmail,
            phone: numericPhone,
            countryCode: String(countryCode || "91").replace(/\D/g, ""),
            phoneE164,
            password: hashedPassword,
        });

        const sessionToken = signSessionToken(newUser);
        setSessionCookie(res, sessionToken);

        return res.status(201).json({
            message: "Account created successfully.",
            token: sessionToken,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Registration failed." });
    }
};

const login = async (req, res) => {
    try {
        const { identifier, email, password } = req.body;
        const loginId = normalizeLoginIdentifier(identifier || email);
        if (!loginId.value || !password) {
            return res.status(400).json({ message: "Email or phone and password are required." });
        }

        if (loginId.type === "email") {
            const emailErr = validateEmail(loginId.value);
            if (emailErr) {
                return res.status(400).json({ message: emailErr });
            }
        }

        if (String(password).length < 8 || String(password).length > 128) {
            return res.status(400).json({ message: "Password must be 8–128 characters." });
        }

        let existingUser = null;
        if (loginId.type === "email") {
            existingUser = await User.findOne({ email: loginId.value }).select("+password");
        } else {
            existingUser = await User.findOne({ phoneE164: loginId.value }).select("+password");
        }

        const rejectLogin = () => {
            const fail = recordFailedLogin(req, loginId);
            if (fail.limited) {
                return sendTooMany(
                    res,
                    "Too many failed login attempts. Try again later.",
                    fail.retryAfterMs,
                );
            }
            return res.status(401).json(genericAuthError());
        };

        if (!existingUser) {
            return rejectLogin();
        }

        const isMatch = existingUser.password
            ? await bcrypt.compare(password, existingUser.password)
            : false;
        if (!isMatch) {
            return rejectLogin();
        }

        const sessionToken = signSessionToken(existingUser);
        setSessionCookie(res, sessionToken);

        return res.json({
            message: "Login successful.",
            token: sessionToken,
        });
    } catch (error) {
        return res.status(500).json({ message: "Login failed." });
    }
};

const googleLogin = async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID) {
        return res.status(503).json({ message: "Google sign-in is not configured." });
    }

    const credential = req.body?.credential;
    const nonce = req.body?.nonce;
    if (
        typeof credential !== "string"
        || credential.length > 10_000
        || typeof nonce !== "string"
        || !/^[A-Za-z0-9_-]{32,128}$/.test(nonce)
    ) {
        return res.status(400).json({ message: "A valid Google credential is required." });
    }

    try {
        const identity = await googleAuthService.verifyGoogleIdentityToken(credential, nonce);
        const nonceIsValid = await googleAuthService.consumeGoogleAuthNonce(nonce);
        if (!nonceIsValid) {
            const error = new Error("Google sign-in challenge expired.");
            error.code = "GOOGLE_IDENTITY_INVALID";
            throw error;
        }
        const user = await googleAuthService.resolveGoogleAccount(identity);
        const sessionToken = signSessionToken(user);
        setSessionCookie(res, sessionToken);
        return res.json({ message: "Google sign-in successful.", token: sessionToken });
    } catch (error) {
        if (error.code === "GOOGLE_ACCOUNT_CONFLICT") {
            return res.status(409).json({ message: "This account is linked to a different Google identity." });
        }
        if (error.code === "GOOGLE_IDENTITY_INVALID") {
            return res.status(401).json({ message: "Google sign-in could not be verified." });
        }
        return res.status(500).json({ message: "Google sign-in failed. Please try again." });
    }
};

const googleAuthNonce = async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID) {
        return res.status(503).json({ message: "Google sign-in is not configured." });
    }

    try {
        const nonce = await googleAuthService.issueGoogleAuthNonce();
        return res.json({ nonce });
    } catch (error) {
        console.error("Could not issue Google auth challenge:", error.message);
        return res.status(500).json({ message: "Could not start Google sign-in." });
    }
};

module.exports = {
    register,
    login,
    loginStart: login,
    googleLogin,
    googleAuthNonce,
};
