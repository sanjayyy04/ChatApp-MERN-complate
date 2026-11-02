const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const validateEmail = (email) => {
    const value = String(email || "").trim().toLowerCase();
    if (!value) return "Email is required.";
    if (value.length > 254) return "Email is too long.";
    if (!EMAIL_RE.test(value)) return "Enter a valid email address.";
    return null;
};

const validatePassword = (password) => {
    if (!password) return "Password is required.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password.length > 128) return "Password must be at most 128 characters.";
    if (!/[a-zA-Z]/.test(password)) return "Password must include at least one letter.";
    if (!/[0-9]/.test(password)) return "Password must include at least one number.";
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
