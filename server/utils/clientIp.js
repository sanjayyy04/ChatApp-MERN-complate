/** Client IP for rate limiting (respects trust proxy in production). */
const getClientIp = (req) => {
    const forwarded = req.headers["x-forwarded-for"];
    if (forwarded) {
        const first = String(forwarded).split(",")[0]?.trim();
        if (first) return first;
    }
    return req.ip || req.socket?.remoteAddress || "unknown";
};

module.exports = { getClientIp };
