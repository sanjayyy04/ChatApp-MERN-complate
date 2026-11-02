const path = require("path");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { urlencoded } = require("express");

const router = require("./routes/user.routes.js");
const authRouter = require("./routes/auth.routes.js");
const pushRouter = require("./routes/push.routes.js");
const { getClientOrigins } = require("./config/cors.js");

const app = express();

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

// Body parser
app.use(express.json());
app.use(urlencoded({ extended: true }));

// Cookie parser
app.use(cookieParser());

// CORS
app.use(
    cors({
        origin: getClientOrigins(),
        credentials: true,
    }),
);

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/auth", authRouter);
app.use("/api/push", pushRouter);
app.use("/api", router);

module.exports = app;