const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { signSessionToken } = require("../services/authSessionService");
const { getAuthCookieOptions } = require("../utils/authCookie");

test("authenticated sessions persist for 30 days", () => {
    process.env.JWT_SECRET = "test-session-secret";
    const token = signSessionToken({ _id: "user-123", sessionVersion: 0 });
    const decoded = jwt.decode(token);
    const thirtyDaysInSeconds = 30 * 24 * 60 * 60;

    assert.equal(decoded.exp - decoded.iat, thirtyDaysInSeconds);
    assert.equal(getAuthCookieOptions().maxAge, thirtyDaysInSeconds * 1000);
});
