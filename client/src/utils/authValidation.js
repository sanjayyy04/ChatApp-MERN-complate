import { parsePhoneNumberFromString } from "libphonenumber-js/max";

const STRICT_EMAIL_RE = /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z](?:[A-Z0-9-]{0,61}[A-Z0-9])?$/i;

export const validateEmail = (email) => {
    const value = String(email || "").trim();
    if (!value) return "Email is required.";
    if (value.length > 254) return "Email is too long.";
    const [localPart, domain] = value.split("@");
    if (
        !STRICT_EMAIL_RE.test(value)
        || localPart.length > 64
        || domain.split(".").some((label) => label.length > 63)
    ) return "Enter a valid email address.";
    return null;
};

export const validatePassword = (password, { register = false } = {}) => {
    if (typeof password !== "string" || !password) return "Password is required.";
    const characterCount = Array.from(password).length;
    if (characterCount < (register ? 15 : 8)) {
        return register
            ? "Password must be at least 15 characters."
            : "Password must be at least 8 characters.";
    }
    if (register && new TextEncoder().encode(password).length > 72) {
        return "Password must be at most 72 UTF-8 bytes.";
    }
    if (!register && password.length > 128) return "Password must be at most 128 characters.";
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

export const validatePhoneDigits = (phone, countryCode = "91") => {
    const raw = String(phone || "").trim();
    const callingCode = String(countryCode || "").replace(/\D/g, "");
    if (!raw) return "Mobile number is required.";
    if (!callingCode) return "Select a valid country code.";
    if (!/^\+?[\d\s().-]+$/.test(raw)) {
        return "Enter a valid mobile number for the selected country code.";
    }

    const isInternational = raw.startsWith("+") || raw.startsWith("00");
    let digits = raw.replace(/\D/g, "");
    if (raw.startsWith("00")) digits = digits.slice(2);
    if (!isInternational) {
        while (digits.startsWith("0") && digits.length > 1) digits = digits.slice(1);
        if (!digits.startsWith(callingCode) || digits.length <= callingCode.length + 6) {
            digits = `${callingCode}${digits}`;
        }
    }

    const parsed = parsePhoneNumberFromString(`+${digits}`);
    const phoneType = parsed?.getType();
    if (
        !parsed?.isValid()
        || parsed.countryCallingCode !== callingCode
        || !["MOBILE", "FIXED_LINE_OR_MOBILE"].includes(phoneType)
    ) {
        return "Enter a valid mobile number for the selected country code.";
    }
    return null;
};

export const validateRegistrationForm = (form) => {
    const errors = {};
    const userNameErr = validateUserName(form.userName);
    if (userNameErr) errors.userName = userNameErr;
    if (!String(form.name || "").trim()) errors.name = "Full name is required.";
    const emailErr = validateEmail(form.email);
    if (emailErr) errors.email = emailErr;
    const phoneErr = validatePhoneDigits(form.phone, form.countryCode);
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
