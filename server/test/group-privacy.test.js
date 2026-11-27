const test = require("node:test");
const assert = require("node:assert/strict");
const Group = require("../models/groupModel");
const groupController = require("../controller/group.controller");
const { sanitizeGroupForClient } = require("../utils/groupChat");
const { claimPendingGroupInvites } = require("../services/groupPhoneInviteService");

const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
});

test("legacy public groups are serialized as private and phone invites stay admin-only", () => {
    const group = {
        _id: "group-1",
        admin: "admin-1",
        isPrivate: false,
        phoneInvites: [{ phoneE164: "+15551234567" }],
        joinRequests: [],
        toObject() {
            return { ...this };
        },
    };

    const memberView = sanitizeGroupForClient(group, "member-1");
    const adminView = sanitizeGroupForClient(group, "admin-1");

    assert.equal(memberView.isPrivate, true);
    assert.equal("phoneInvites" in memberView, false);
    assert.equal(adminView.isPrivate, true);
    assert.equal(adminView.phoneInvites.length, 1);
});

test("public group discovery returns no groups", async () => {
    const response = makeResponse();
    await groupController.listDiscoverableGroups({}, response);

    assert.deepEqual(response.body, { data: [] });
});

test("joining by group id is rejected; an invite link is required", async () => {
    const response = makeResponse();
    await groupController.joinGroup({}, response);

    assert.equal(response.statusCode, 403);
    assert.match(response.body.message, /invite link/i);
});

test("a private group invite link can add a non-friend", async (t) => {
    const group = {
        _id: "group-1",
        admin: "admin-1",
        inviteCode: "valid-invite",
        isPrivate: true,
        members: ["admin-1"],
        joinRequests: [],
        maxMembers: 10,
        phoneInvites: [],
        async save() {},
    };
    t.mock.method(Group, "findOne", async () => group);
    t.mock.method(Group, "findById", () => {
        const query = Promise.resolve(group);
        query.populate = () => query;
        return query;
    });

    const response = makeResponse();
    await groupController.joinGroupByInvite(
        { body: { code: "valid-invite" }, user: { _id: "non-friend" } },
        response,
    );

    assert.equal(response.statusCode, 201);
    assert.deepEqual(group.members, ["admin-1", "non-friend"]);
    assert.equal(response.body.data.isPrivate, true);
});

test("a registered account claims its pending phone invites", async (t) => {
    const phoneE164 = "+447911123456";
    const group = {
        members: ["admin-1"],
        maxMembers: 10,
        phoneInvites: [{ phoneE164 }],
        async save() {},
    };
    t.mock.method(Group, "find", async (filter) => {
        assert.deepEqual(filter, { "phoneInvites.phoneE164": phoneE164 });
        return [group];
    });

    assert.equal(await claimPendingGroupInvites("user-1", phoneE164), 1);
    assert.deepEqual(group.members, ["admin-1", "user-1"]);
    assert.deepEqual(group.phoneInvites, []);
});

test("full groups keep phone invites pending", async (t) => {
    const phoneE164 = "+447911123456";
    const invite = { phoneE164 };
    const group = {
        members: ["admin-1", "member-1"],
        maxMembers: 2,
        phoneInvites: [invite],
        async save() {},
    };
    t.mock.method(Group, "find", async () => [group]);

    assert.equal(await claimPendingGroupInvites("user-1", phoneE164), 0);
    assert.deepEqual(group.members, ["admin-1", "member-1"]);
    assert.deepEqual(group.phoneInvites, [invite]);
});
