const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware.js");
const { requireSession } = require("../middleware/auth.middleware.js");
const {
    getVapidPublicKeyController,
    subscribePushController,
    unsubscribePushController,
} = require("../controller/push.controller.js");

const chatGuard = [authMiddleware, requireSession];

router.get("/vapid-public-key", getVapidPublicKeyController);
router.post("/subscribe", ...chatGuard, subscribePushController);
router.delete("/subscribe", ...chatGuard, unsubscribePushController);

module.exports = router;
