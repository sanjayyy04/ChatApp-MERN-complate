const express = require("express");
const { register, login, loginStart } = require("../controller/auth.controller.js");
const { registerRateLimit, loginRateLimit } = require("../middleware/authRateLimit.js");

const authRouter = express.Router();

authRouter.post("/register", registerRateLimit, register);
authRouter.post("/login", loginRateLimit, login);
authRouter.post("/login/start", loginRateLimit, loginStart);
authRouter.get("/health", (req, res) => res.json({ ok: true, service: "auth" }));

module.exports = authRouter;
