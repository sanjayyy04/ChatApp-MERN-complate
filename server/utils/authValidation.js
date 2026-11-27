const EMAIL_RE = /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z](?:[A-Z0-9-]{0,61}[A-Z0-9])?$/i;

const validateEmail = (email) => {
    const value = String(email || "").trim().toLowerCase();
    if (!value) return "Email is required.";
    if (value.length > 254) return "Email is too long.";
    const [localPart, domain] = value.split("@");
    if (
        !EMAIL_RE.test(value)
        || localPart.length > 64
        || domain.split(".").some((label) => label.length > 63)
    ) return "Enter a valid email address.";
    return null;
};

const validatePassword = (password) => {
    if (typeof password !== "string" || !password) return "Password is required.";
    if (Array.from(password).length < 15) return "Password must be at least 15 characters.";
    if (Buffer.byteLength(password, "utf8") > 72) return "Password must be at most 72 UTF-8 bytes.";
    return null;
};

const validateUserName = (userName) => {
    const value = String(userName || "").trim();
    if (!value) return "Username is required.";
    if (value.length < 3 || value.length > 30) return "Username must be 3–30 characters.";
    if (!/^[a-zA-Z0-9_]+$/.test(value)) return "Username may only use letters, numbers, and underscore.";
    return null;
};

module.exports = { validateEmail, validatePassword, validateUserName, EMAIL_RE };
