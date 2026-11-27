const test = require("node:test");
const assert = require("node:assert/strict");
const { OAuth2Client } = require("google-auth-library");
const bcrypt = require("bcrypt");
const User = require("../models/userModel");
const authController = require("../controller/auth.controller");
const googleAuthService = require("../services/googleAuthService");

const makeResponse = () => ({
    statusCode: 200,
    body: null,
    cookieValue: null,
    cookieOptions: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
    cookie(name, value, options) {
        this.cookieValue = { name, value };
        this.cookieOptions = options;
        return this;
    },
});

const queryResult = (value) => {
    const query = Promise.resolve(value);
    query.select = async () => value;
    return query;
};

const validPayload = (overrides = {}) => ({
    sub: "google-sub-123",
    email: "person@example.com",
    email_verified: true,
    name: "Test Person",
    picture: "https://example.com/avatar.png",
    iss: "https://accounts.google.com",
    aud: "chatme-client-id",
    exp: Math.floor(Date.now() / 1000) + 60,
    nonce: "a".repeat(43),
    ...overrides,
});

test("Google token verification enforces the configured audience and nonce", async (t) => {
    process.env.GOOGLE_CLIENT_ID = "chatme-client-id";
    let payload = validPayload();
    const verifier = t.mock.method(OAuth2Client.prototype, "verifyIdToken", async (options) => {
        assert.equal(options.audience, "chatme-client-id");
        assert.equal(options.idToken, "signed-google-token");
        return { getPayload: () => payload };
    });

    const identity = await googleAuthService.verifyGoogleIdentityToken("signed-google-token", "a".repeat(43));
    assert.deepEqual(identity, {
        sub: "google-sub-123",
        email: "person@example.com",
        name: "Test Person",
        picture: "https://example.com/avatar.png",
    });
    assert.equal(verifier.mock.callCount(), 1);

    for (const invalidPayload of [
        validPayload({ aud: "another-client" }),
        validPayload({ azp: "another-client" }),
        validPayload({ iss: "https://attacker.example" }),
        validPayload({ exp: Math.floor(Date.now() / 1000) - 1 }),
        validPayload({ email_verified: false }),
        validPayload({ nonce: "different-nonce" }),
    ]) {
        payload = invalidPayload;
        await assert.rejects(
            googleAuthService.verifyGoogleIdentityToken("signed-google-token", "a".repeat(43)),
            { code: "GOOGLE_IDENTITY_INVALID" },
        );
    }

    payload = validPayload();
    verifier.mock.restore();
});

test("Google login nonces are stored as hashes and consumed once", async () => {
    const records = new Map();
    const challengeModel = {
        create: async (record) => {
            assert.equal(record.nonceHash.length, 64);
            assert.ok(record.expiresAt.getTime() > Date.now());
            records.set(record.nonceHash, record);
        },
        findOneAndDelete: async (criteria) => {
            const record = records.get(criteria.nonceHash);
            if (!record || record.expiresAt <= criteria.expiresAt.$gt) return null;
            records.delete(criteria.nonceHash);
            return record;
        },
    };
    process.env.GOOGLE_CLIENT_ID = "chatme-client-id";

    const nonce = await googleAuthService.issueGoogleAuthNonce(challengeModel);
    assert.match(nonce, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(await googleAuthService.consumeGoogleAuthNonce(nonce, challengeModel), true);
    assert.equal(await googleAuthService.consumeGoogleAuthNonce(nonce, challengeModel), false);
});

test("Google sign-in creates a verified account without a password or phone", async () => {
    const createdUsers = [];
    const userModel = {
        findOne: (criteria) => {
            if (criteria.googleId) {
                assert.deepEqual(criteria, { googleId: "google-sub-123" });
                return Promise.resolve(null);
            }
            assert.deepEqual(criteria, { email: "person@example.com" });
            return queryResult(null);
        },
        create: async (account) => {
            createdUsers.push(account);
            return { ...account, _id: "new-google-user" };
        },
    };

    const user = await googleAuthService.resolveGoogleAccount({
        ...validPayload(),
        email: "person@example.com",
    }, userModel);

    assert.equal(user._id, "new-google-user");
    assert.equal(createdUsers.length, 1);
    assert.equal(createdUsers[0].emailVerified, true);
    assert.equal(createdUsers[0].verificationRequired, false);
    assert.equal(createdUsers[0].googleId, "google-sub-123");
    assert.equal(Object.hasOwn(createdUsers[0], "password"), false);
    assert.equal(Object.hasOwn(createdUsers[0], "phone"), false);
    assert.match(createdUsers[0].userName, /^[a-z0-9_]{3,30}$/);
});

test("Google sign-in securely links an existing account with the same verified email", async () => {
    const existing = { _id: "existing-user", email: "person@example.com", googleId: undefined };
    const linked = { ...existing, googleId: "google-sub-123", emailVerified: true };
    let createCalled = false;
    const userModel = {
        findOne: (criteria) => {
            if (criteria.googleId) return Promise.resolve(null);
            assert.deepEqual(criteria, { email: "person@example.com" });
            return queryResult(existing);
        },
        findOneAndUpdate: async (filter, update, options) => {
            assert.equal(filter._id, existing._id);
            assert.deepEqual(update.$set, {
                googleId: "google-sub-123",
                emailVerified: true,
                verificationRequired: false,
            });
            assert.equal(options.new, true);
            return linked;
        },
        create: async () => {
            createCalled = true;
            throw new Error("Should not create a duplicate user.");
        },
    };

    const user = await googleAuthService.resolveGoogleAccount({
        sub: "google-sub-123",
        email: "person@example.com",
        name: "Test Person",
        picture: "",
    }, userModel);

    assert.equal(user, linked);
    assert.equal(createCalled, false);
});

test("Google sign-in refuses to link an email already linked to another Google identity", async () => {
    const existing = {
        _id: "existing-user",
        email: "person@example.com",
        googleId: "different-google-subject",
    };
    const userModel = {
        findOne: (criteria) => criteria.googleId
            ? Promise.resolve(null)
            : queryResult(existing),
        findOneAndUpdate: async () => {
            throw new Error("Must not overwrite a different Google identity.");
        },
        create: async () => {
            throw new Error("Must not create a duplicate account.");
        },
    };

    await assert.rejects(
        googleAuthService.resolveGoogleAccount({
            sub: "google-sub-123",
            email: "person@example.com",
            picture: "",
        }, userModel),
        { code: "GOOGLE_ACCOUNT_CONFLICT" },
    );
});

test("Google sign-in reuses an account already linked by Google subject", async () => {
    const linkedUser = { _id: "linked-user" };
    const userModel = {
        findOne: (criteria) => {
            assert.deepEqual(criteria, { googleId: "google-sub-123" });
            return Promise.resolve(linkedUser);
        },
        create: async () => {
            throw new Error("A linked account must not be duplicated.");
        },
    };

    assert.equal(await googleAuthService.resolveGoogleAccount({
        sub: "google-sub-123",
        email: "person@example.com",
        picture: "",
    }, userModel), linkedUser);
});

test("Google auth endpoint creates the regular JWT cookie session", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.GOOGLE_CLIENT_ID = "chatme-client-id";
    process.env.JWT_SECRET = "test-jwt-signing-secret";
    process.env.NODE_ENV = "production";
    t.after(() => {
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
    });

    const user = { _id: "google-user", sessionVersion: 0 };
    t.mock.method(googleAuthService, "verifyGoogleIdentityToken", async () => ({
        sub: "google-sub-123",
        email: "person@example.com",
        name: "Test Person",
        picture: "",
    }));
    t.mock.method(googleAuthService, "consumeGoogleAuthNonce", async (nonce) => nonce === "a".repeat(43));
    t.mock.method(googleAuthService, "resolveGoogleAccount", async () => user);

    const response = makeResponse();
    await authController.googleLogin({
        body: { credential: "signed-token", nonce: "a".repeat(43) },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.message, "Google sign-in successful.");
    assert.equal(response.cookieValue.name, "token");
    assert.equal(response.cookieOptions.httpOnly, true);
    assert.equal(response.cookieOptions.secure, true);
    assert.equal(response.cookieOptions.sameSite, "none");
    assert.equal(typeof response.body.token, "string");
});

test("Google nonce endpoint returns a short-lived sign-in challenge", async (t) => {
    const originalClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = "chatme-client-id";
    t.after(() => {
        if (originalClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = originalClientId;
    });
    t.mock.method(googleAuthService, "issueGoogleAuthNonce", async () => "server-generated-nonce");
    const response = makeResponse();

    await authController.googleAuthNonce({}, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.nonce, "server-generated-nonce");
});

test("Google auth failures do not create sessions", async (t) => {
    process.env.GOOGLE_CLIENT_ID = "chatme-client-id";
    t.mock.method(googleAuthService, "verifyGoogleIdentityToken", async () => {
        const error = new Error("invalid token");
        error.code = "GOOGLE_IDENTITY_INVALID";
        throw error;
    });
    const response = makeResponse();

    await authController.googleLogin({
        body: { credential: "tampered-token", nonce: "a".repeat(43) },
    }, response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.cookieValue, null);
});

test("Google-only accounts cannot bypass password login", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "test-jwt-signing-secret";
    t.after(() => {
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
    });

    t.mock.method(User, "findOne", () => queryResult({
        _id: "google-user",
        password: undefined,
    }));
    const compare = t.mock.method(bcrypt, "compare", async () => true);
    const response = makeResponse();

    await authController.login({
        body: { identifier: "person@example.com", password: "A-valid-password1" },
        ip: `test-${Date.now()}`,
        headers: {},
    }, response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.cookieValue, null);
    assert.equal(compare.mock.callCount(), 0);
});

test("existing email and password login continues to use the current session flow", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "test-jwt-signing-secret";
    t.after(() => {
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
    });

    t.mock.method(User, "findOne", () => queryResult({
        _id: "password-user",
        sessionVersion: 2,
        password: "stored-hash",
    }));
    t.mock.method(bcrypt, "compare", async () => true);
    const response = makeResponse();

    await authController.login({
        body: { identifier: "person@example.com", password: "A-valid-password1" },
        ip: `test-success-${Date.now()}`,
        headers: {},
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.message, "Login successful.");
    assert.equal(response.cookieValue.name, "token");
});

test("Google auth endpoint reports missing configuration", async (t) => {
    const originalClientId = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    t.after(() => {
        if (originalClientId !== undefined) process.env.GOOGLE_CLIENT_ID = originalClientId;
    });

    const response = makeResponse();
    await authController.googleLogin({ body: {} }, response);

    assert.equal(response.statusCode, 503);
    assert.equal(response.cookieValue, null);
});

test("existing email and password registration continues to create a session", async (t) => {
    const originalSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "test-jwt-signing-secret";
    t.after(() => {
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
    });

    t.mock.method(User, "findOne", async () => null);
    t.mock.method(bcrypt, "hash", async () => "hashed-password");
    t.mock.method(User, "create", async (account) => ({
        ...account,
        _id: "password-user",
        sessionVersion: 0,
    }));
    const response = makeResponse();

    await authController.register({
        body: {
            userName: "existing_user",
            name: "Existing User",
            email: "person@example.com",
            phone: "9876543210",
            countryCode: "91",
            password: "A-valid-password1",
        },
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.message, "Account created successfully.");
    assert.equal(response.cookieValue.name, "token");
});
