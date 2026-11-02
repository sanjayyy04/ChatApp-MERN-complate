const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export const validateEmail = (email) => {
    const value = String(email || "").trim();
    if (!value) return "Email is required.";
    if (value.length > 254) return "Email is too long.";
    if (!EMAIL_RE.test(value)) return "Enter a valid email address.";
    return null;
};

export const validatePassword = (password, { register = false } = {}) => {
    if (!password) return "Password is required.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password.length > 128) return "Password must be at most 128 characters.";
    if (register) {
        if (!/[a-zA-Z]/.test(password)) return "Password must include at least one letter.";
        if (!/[0-9]/.test(password)) return "Password must include at least one number.";
    }
    return null;
};

export const validateUserName = (userName) => {
    const value = String(userName || "").trim();
    if (!value) return "Username is required.";
    if (value.length < 3 || value.length > 30) return "Username must be 3–30 characters.";
    if (!/^[a-zA-Z0-9_]+$/.test(value)) return "Username may only use letters, numbers, and underscore.";
    return null;
};

export const validateLoginIdentifier = (identifier) => {
    const value = String(identifier || "").trim();
    if (!value) return "Email or mobile number is required.";
    if (value.includes("@")) {
        return validateEmail(value);
    }
    const digits = value.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
        return "Enter a valid email or mobile number.";
    }
    return null;
};

export const validatePhoneDigits = (phone) => {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "Mobile number is required.";
    if (digits.length < 8 || digits.length > 15) return "Enter a valid mobile number.";
    return null;
};

export const validateRegistrationForm = (form) => {
    const errors = {};
    const userNameErr = validateUserName(form.userName);
    if (userNameErr) errors.userName = userNameErr;
    if (!String(form.name || "").trim()) errors.name = "Full name is required.";
    const emailErr = validateEmail(form.email);
    if (emailErr) errors.email = emailErr;
    const phoneErr = validatePhoneDigits(form.phone);
    if (phoneErr) errors.phone = phoneErr;
    const passwordErr = validatePassword(form.password, { register: true });
    if (passwordErr) errors.password = passwordErr;
    return errors;
};

export const validateLoginForm = (form) => {
    const errors = {};
    const idErr = validateLoginIdentifier(form.identifier);
    if (idErr) errors.identifier = idErr;
    const passwordErr = validatePassword(form.password);
    if (passwordErr) errors.password = passwordErr;
    return errors;
};
