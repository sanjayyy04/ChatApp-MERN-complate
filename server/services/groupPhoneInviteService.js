const Group = require("../models/groupModel");
const { canAddMember, isMember } = require("../utils/groupChat");
const { broadcastGroupUpdated } = require("../utils/groupMessageEvents");

const claimPendingGroupInvites = async (userId, phoneE164) => {
    if (!phoneE164) return 0;

    const groups = await Group.find({ "phoneInvites.phoneE164": phoneE164 });
    let claimedCount = 0;
    for (const group of groups) {
        const phoneInvites = group.phoneInvites || [];
        const hasInvite = phoneInvites.some((invite) => invite.phoneE164 === phoneE164);
        if (!hasInvite) continue;

        if (isMember(group, userId)) {
            group.phoneInvites = phoneInvites.filter((invite) => invite.phoneE164 !== phoneE164);
            await group.save();
            continue;
        }
        if (!canAddMember(group)) continue;

        group.members.push(userId);
        group.phoneInvites = phoneInvites.filter((invite) => invite.phoneE164 !== phoneE164);
        await group.save();
        const memberIds = group.members.map((member) => String(member._id || member));
        broadcastGroupUpdated(group, memberIds);
        claimedCount += 1;
    }

    return claimedCount;
};

module.exports = { claimPendingGroupInvites };
