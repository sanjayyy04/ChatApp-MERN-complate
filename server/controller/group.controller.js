const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Group = require("../models/groupModel");
const GroupMessage = require("../models/groupMessageModel");
const User = require("../models/userModel");
const { areFriends } = require("../utils/chat");
const { escapeRegex } = require("../utils/escapeRegex");
const { generateInviteCode } = require("../utils/groupInvite");
const {
    getGroupIfMember,
    isGroupAdmin,
    isMember,
    canSendGroupMessage,
    ensureFriendsForMembers,
    canAddMember,
    sanitizeGroupForClient,
} = require("../utils/groupChat");
const {
    broadcastGroupMessage,
    broadcastGroupUpdated,
    broadcastGroupDeleted,
} = require("../utils/groupMessageEvents");
const { queueGroupMessagePush } = require("../services/pushNotificationService");
const { claimPendingGroupInvites } = require("../services/groupPhoneInviteService");
const { normalizePhone } = require("../utils/phoneNormalize");
const { parsePhoneNumberFromString } = require("libphonenumber-js/max");

const removeChatAttachmentFile = (attachmentUrl) => {
    if (!attachmentUrl?.startsWith("/uploads/chat/")) return;
    const filePath = path.join(__dirname, "..", attachmentUrl.replace(/^\//, ""));
    fs.unlink(filePath, () => {});
};

const memberIdsOf = (group) => group.members.map((member) => String(member._id || member));

const populateGroup = (query) => query
    .populate("admin", "-password")
    .populate("members", "-password")
    .populate("joinRequests.user", "-password");

const respondGroup = (group, viewerId, res, message, status = 200) => {
    const payload = sanitizeGroupForClient(group, viewerId);
    return res.status(status).json({ message, data: payload });
};

const listGroups = async (req, res) => {
    const currentUser = await User.findById(req.user._id).select("phoneE164 phone countryCode");
    const currentPhone = currentUser?.phoneE164
        || normalizePhone(currentUser?.countryCode, currentUser?.phone);
    if (currentPhone) {
        await claimPendingGroupInvites(req.user._id, currentPhone);
    }

    const groups = await Group.aggregate([
        { $match: { members: req.user._id } },
        {
            $lookup: {
                from: GroupMessage.collection.name,
                let: { groupId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$group", "$$groupId"] },
                            deletedFor: { $nin: [req.user._id] },
                        },
                    },
                    { $sort: { createdAt: -1 } },
                    { $limit: 1 },
                    { $project: { _id: 0, createdAt: 1 } },
                ],
                as: "latestMessage",
            },
        },
        {
            $addFields: {
                lastMessageAt: {
                    $ifNull: [
                        { $arrayElemAt: ["$latestMessage.createdAt", 0] },
                        "$updatedAt",
                    ],
                },
            },
        },
        { $sort: { lastMessageAt: -1, _id: 1 } },
        {
            $project: {
                name: 1,
                admin: 1,
                members: 1,
                onlyAdminCanSend: 1,
                isPrivate: 1,
                requireJoinApproval: 1,
                inviteCode: 1,
                joinRequests: 1,
                maxMembers: 1,
                createdAt: 1,
                updatedAt: 1,
                lastMessageAt: 1,
            },
        },
    ]);
    return res.json({
        data: groups.map((group) => sanitizeGroupForClient(group, req.user._id)),
    });
};

const createGroup = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim();
        const memberIds = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];
        const isPrivate = true;
        const requireJoinApproval = true;

        if (!name) return res.status(400).json({ message: "Group name is required." });

        const validMemberIds = memberIds.filter((id) => mongoose.isValidObjectId(id));
        const friendIds = await ensureFriendsForMembers(req.user._id, validMemberIds);
        const uniqueMembers = [req.user._id, ...friendIds];

        let inviteCode = generateInviteCode();
        for (let attempt = 0; attempt < 5; attempt += 1) {
            // eslint-disable-next-line no-await-in-loop
            const exists = await Group.exists({ inviteCode });
            if (!exists) break;
            inviteCode = generateInviteCode();
        }

        const group = await Group.create({
            name,
            admin: req.user._id,
            members: uniqueMembers,
            onlyAdminCanSend: false,
            isPrivate,
            requireJoinApproval,
            inviteCode,
        });

        const populated = await populateGroup(Group.findById(group._id));

        try {
            broadcastGroupUpdated(populated, memberIdsOf(populated));
        } catch (broadcastError) {
            console.error("group:updated broadcast failed:", broadcastError.message);
        }
        return respondGroup(populated, req.user._id, res, "Group created.", 201);
    } catch (error) {
        console.error("createGroup failed:", error);
        return res.status(500).json({ message: error.message || "Could not create group." });
    }
};

const getGroup = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.groupId)) {
        return res.status(404).json({ message: "Group not found." });
    }
    const group = await populateGroup(Group.findById(req.params.groupId));
    const doc = await group;
    if (!doc || !isMember(doc, req.user._id)) {
        return res.status(404).json({ message: "Group not found." });
    }
    if (isGroupAdmin(doc, req.user._id) && !doc.inviteCode) {
        doc.inviteCode = generateInviteCode();
        await Group.updateOne({ _id: doc._id }, { inviteCode: doc.inviteCode });
    }
    return respondGroup(doc, req.user._id, res, "Group loaded.");
};

const updateGroupSettings = async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can change settings." });
        }

        if (req.body.name !== undefined) {
            const name = String(req.body.name).trim();
            if (!name) return res.status(400).json({ message: "Group name cannot be empty." });
            group.name = name;
        }
        if (req.body.onlyAdminCanSend !== undefined) {
            group.onlyAdminCanSend = Boolean(req.body.onlyAdminCanSend);
        }
        group.isPrivate = true;
        group.requireJoinApproval = true;

        await group.save();
        const populated = await populateGroup(Group.findById(group._id));
        broadcastGroupUpdated(populated, memberIdsOf(populated));
        return respondGroup(populated, req.user._id, res, "Group settings updated.");
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not update group." });
    }
};

const addGroupMembers = async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can add members." });
        }

        let responseMessage = "Members added.";
        const phoneNumber = String(req.body.phoneNumber || "").trim();
        if (phoneNumber) {
            const phoneE164 = normalizePhone("", phoneNumber);
            if (!phoneE164) {
                return res.status(400).json({
                    message: "Enter a valid phone number in international format, including its country code.",
                });
            }

            const parsedPhone = parsePhoneNumberFromString(phoneE164);
            const legacyPhoneNumbers = [
                Number(parsedPhone.nationalNumber),
                Number(phoneE164.slice(1)),
            ].filter((value) => Number.isSafeInteger(value) && value > 0);
            const existingUser = await User.findOne({
                $or: [
                    { phoneE164 },
                    {
                        countryCode: parsedPhone.countryCallingCode,
                        phone: { $in: legacyPhoneNumbers },
                    },
                ],
            }).select("_id");
            if (existingUser) {
                if (isMember(group, existingUser._id)) {
                    return res.status(409).json({ message: "This user is already a group member." });
                }
                if (!canAddMember(group)) {
                    return res.status(403).json({ message: "This group is full." });
                }
                group.members.push(existingUser._id);
                responseMessage = "Member added to the group.";
            } else {
                if (!canAddMember(group)) {
                    return res.status(403).json({ message: "This group is full." });
                }
                const hasPendingInvite = (group.phoneInvites || []).some(
                    (invite) => invite.phoneE164 === phoneE164,
                );
                if (hasPendingInvite) {
                    return res.status(409).json({ message: "An invite for this phone number is already pending." });
                }
                if (!group.phoneInvites) group.phoneInvites = [];
                group.phoneInvites.push({ phoneE164, invitedBy: req.user._id });
                responseMessage = "Invite saved. The group will appear after the invited user signs up with this number.";
            }
        } else {
            const incoming = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];
            const validIds = incoming.filter((id) => mongoose.isValidObjectId(id));
            const friendIds = await ensureFriendsForMembers(req.user._id, validIds);
            const existing = new Set(group.members.map(String));
            const newIds = friendIds.filter((id) => !existing.has(String(id)));
            if (group.members.length + newIds.length > Math.min(group.maxMembers || 100, 256)) {
                return res.status(403).json({ message: "This group is full." });
            }
            newIds.forEach((id) => existing.add(String(id)));
            group.members = [...existing];
        }
        await group.save();

        const populated = await populateGroup(Group.findById(group._id));
        broadcastGroupUpdated(populated, memberIdsOf(populated));
        return respondGroup(populated, req.user._id, res, responseMessage);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not add members." });
    }
};

const removePhoneInvite = async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can manage phone invites." });
        }
        const inviteIndex = (group.phoneInvites || []).findIndex(
            (invite) => String(invite._id) === String(req.params.inviteId),
        );
        if (inviteIndex < 0) return res.status(404).json({ message: "Phone invite not found." });

        group.phoneInvites.splice(inviteIndex, 1);
        await group.save();
        const populated = await populateGroup(Group.findById(group._id));
        return respondGroup(populated, req.user._id, res, "Phone invite removed.");
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not remove phone invite." });
    }
};

const removeGroupMember = async (req, res) => {
    try {
        const { groupId, userId } = req.params;
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).json({ message: "Invalid user." });
        }

        const group = await Group.findById(groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });

        const requesterId = String(req.user._id);
        const targetId = String(userId);
        const adminId = String(group.admin);

        if (targetId === adminId) {
            return res.status(400).json({ message: "Cannot remove the group admin." });
        }

        const isAdmin = requesterId === adminId;
        const isSelf = requesterId === targetId;
        if (!isAdmin && !isSelf) {
            return res.status(403).json({ message: "You cannot remove this member." });
        }

        group.members = group.members.filter((member) => String(member) !== targetId);
        await group.save();

        const populated = await Group.findById(group._id)
            .populate("admin", "-password")
            .populate("members", "-password");
        broadcastGroupUpdated(populated, [...memberIdsOf(populated), targetId]);
        return respondGroup(populated, req.user._id, res, "Member removed.");
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not remove member." });
    }
};

const deleteGroup = async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can delete the group." });
        }

        const members = memberIdsOf(group);
        const messages = await GroupMessage.find({ group: group._id }).select("attachmentUrl");
        messages.forEach((message) => removeChatAttachmentFile(message.attachmentUrl));
        await GroupMessage.deleteMany({ group: group._id });
        await Group.findByIdAndDelete(group._id);
        broadcastGroupDeleted(group._id, members);
        return res.json({ message: "Group deleted." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not delete group." });
    }
};

const getGroupMessages = async (req, res) => {
    const group = await getGroupIfMember(req.params.groupId, req.user._id);
    if (!group) return res.status(404).json({ message: "Group not found." });

    const messages = await GroupMessage.find({
        group: group._id,
        deletedFor: { $nin: [req.user._id] },
    })
        .sort({ createdAt: 1 })
        .populate("sender", "-password");

    return res.json({ data: messages });
};

const sendGroupAttachment = async (req, res) => {
    try {
        const group = await getGroupIfMember(req.params.groupId, req.user._id);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!canSendGroupMessage(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can send messages in this group." });
        }
        if (!req.file) return res.status(400).json({ message: "Attachment is required." });

        let messageType = "file";
        if (req.file.mimetype.startsWith("image/")) messageType = "image";
        else if (req.file.mimetype.startsWith("video/")) messageType = "video";

        const message = await GroupMessage.create({
            group: group._id,
            sender: req.user._id,
            text: String(req.body.caption || "").trim().slice(0, 2000),
            messageType,
            attachmentUrl: `/uploads/chat/${req.file.filename}`,
            attachmentName: req.file.originalname,
            attachmentMime: req.file.mimetype,
        });

        const populated = await GroupMessage.findById(message._id).populate("sender", "-password");
        broadcastGroupMessage(populated, memberIdsOf(group));
        queueGroupMessagePush({
            memberIds: memberIdsOf(group),
            senderId: req.user._id,
            groupId: group._id,
            groupName: group.name,
            message: populated,
        }).catch(() => {});
        return res.status(201).json({ message: "Attachment sent.", data: populated });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not send attachment." });
    }
};

const searchFriendsForGroup = async (req, res) => {
    const query = String(req.query.q || "").trim();
    if (!query) return res.json({ data: [] });

    const group = await getGroupIfMember(req.params.groupId, req.user._id);
    if (!group) return res.status(404).json({ message: "Group not found." });
    if (!isGroupAdmin(group, req.user._id)) {
        return res.status(403).json({ message: "Only the group admin can search members." });
    }

    const memberSet = new Set(group.members.map((m) => String(m._id || m)));
    const users = await User.find({
        userName: { $regex: escapeRegex(query), $options: "i" },
        _id: { $ne: req.user._id, $nin: [...memberSet] },
    }).select("-password").limit(15);

    const filtered = [];
    for (const candidate of users) {
        // eslint-disable-next-line no-await-in-loop
        if (await areFriends(req.user._id, candidate._id)) filtered.push(candidate);
    }

    return res.json({ data: filtered });
};

const listDiscoverableGroups = async (req, res) => {
    return res.json({ data: [] });
};

const joinGroup = async (req, res) => {
    return res.status(403).json({
        message: "Groups are invite-only. Join with an invite link or ask the group admin to add you.",
    });
};

const joinGroupByInvite = async (req, res) => {
    try {
        const code = String(req.body.code || "").trim();
        if (!code || code.length > 64) {
            return res.status(400).json({ message: "A valid invite code is required." });
        }

        const group = await Group.findOne({ inviteCode: code });
        if (!group) return res.status(404).json({ message: "Invalid or expired invite link." });
        if (isMember(group, req.user._id)) {
            return res.status(400).json({ message: "You are already in this group." });
        }
        if (!canAddMember(group)) {
            return res.status(403).json({ message: "This group is full." });
        }

        group.members.push(req.user._id);
        group.joinRequests = group.joinRequests.filter(
            (request) => String(request.user) !== String(req.user._id),
        );
        await group.save();
        const populated = await populateGroup(Group.findById(group._id));
        broadcastGroupUpdated(populated, memberIdsOf(populated));
        return respondGroup(populated, req.user._id, res, "You joined the group.", 201);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not join with invite." });
    }
};

const previewGroupInvite = async (req, res) => {
    const code = String(req.params.code || "").trim();
    if (!code) return res.status(400).json({ message: "Invite code is required." });
    const group = await Group.findOne({ inviteCode: code }).select("name isPrivate");
    if (!group) return res.status(404).json({ message: "Invalid or expired invite link." });
    return res.json({
        data: {
            groupId: group._id,
            name: group.name,
            isPrivate: true,
            requiresLogin: true,
        },
    });
};

const listJoinRequests = async (req, res) => {
    const group = await populateGroup(Group.findById(req.params.groupId));
    const doc = await group;
    if (!doc || !isGroupAdmin(doc, req.user._id)) {
        return res.status(403).json({ message: "Only the group admin can view join requests." });
    }
    return res.json({ data: doc.joinRequests || [] });
};

const respondJoinRequest = async (req, res) => {
    try {
        const { groupId, userId } = req.params;
        const action = req.body.action === "approve" ? "approve" : "reject";
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).json({ message: "Invalid user." });
        }

        const group = await Group.findById(groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can respond to requests." });
        }

        const requestIndex = group.joinRequests.findIndex(
            (request) => String(request.user) === String(userId),
        );
        if (requestIndex === -1) {
            return res.status(404).json({ message: "Join request not found." });
        }

        group.joinRequests.splice(requestIndex, 1);

        if (action === "approve") {
            if (!canAddMember(group)) {
                return res.status(403).json({ message: "Group is full. Cannot approve more members." });
            }
            if (!isMember(group, userId)) {
                group.members.push(userId);
            }
        }

        await group.save();
        const populated = await populateGroup(Group.findById(group._id));
        broadcastGroupUpdated(populated, [...memberIdsOf(populated), String(userId)]);
        return respondGroup(
            populated,
            req.user._id,
            res,
            action === "approve" ? "Member approved." : "Join request rejected.",
        );
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not update join request." });
    }
};

const regenerateGroupInvite = async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group) return res.status(404).json({ message: "Group not found." });
        if (!isGroupAdmin(group, req.user._id)) {
            return res.status(403).json({ message: "Only the group admin can rotate the invite link." });
        }

        let inviteCode = generateInviteCode();
        for (let attempt = 0; attempt < 5; attempt += 1) {
            // eslint-disable-next-line no-await-in-loop
            const exists = await Group.exists({ inviteCode, _id: { $ne: group._id } });
            if (!exists) break;
            inviteCode = generateInviteCode();
        }
        group.inviteCode = inviteCode;
        await group.save();
        const populated = await populateGroup(Group.findById(group._id));
        return respondGroup(populated, req.user._id, res, "Invite link rotated.");
    } catch (error) {
        return res.status(500).json({ message: error.message || "Could not rotate invite." });
    }
};

module.exports = {
    listGroups,
    createGroup,
    getGroup,
    updateGroupSettings,
    addGroupMembers,
    removePhoneInvite,
    removeGroupMember,
    deleteGroup,
    getGroupMessages,
    sendGroupAttachment,
    searchFriendsForGroup,
    listDiscoverableGroups,
    joinGroup,
    joinGroupByInvite,
    previewGroupInvite,
    listJoinRequests,
    respondJoinRequest,
    regenerateGroupInvite,
};
