const { hitRateLimit } = require("../utils/rateLimitStore");
const { getClientIp } = require("../utils/clientIp");

const sendTooMany = (res, message, retryAfterMs) => {
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    res.set("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({
        message,
        retryAfterSeconds,
    });
};

const createIpLimiter = (prefix, windowMs, max, message) => (req, res, next) => {
    const ip = getClientIp(req);
    const result = hitRateLimit(`${prefix}:ip:${ip}`, { windowMs, max });
    if (result.limited) {
        return sendTooMany(res, message, result.retryAfterMs);
    }
    next();
};

/** Max requests per IP per window (all login/register attempts). */
const registerRateLimit = createIpLimiter(
    "auth-register",
    60 * 60 * 1000,
    5,
    "Too many registration attempts from this network. Try again later.",
);

const loginRateLimit = createIpLimiter(
    "auth-login",
    15 * 60 * 1000,
    12,
    "Too many login attempts from this network. Try again later.",
);

module.exports = { registerRateLimit, loginRateLimit, getClientIp, sendTooMany };
