const { parsePhoneNumberFromString } = require("libphonenumber-js/max");

/** Validate and normalize a national or international number to E.164. */
const normalizePhone = (countryCode, phoneRaw) => {
    const cc = String(countryCode || "").replace(/\D/g, "");
    const raw = String(phoneRaw || "").trim();
    if (cc.length > 3 || !raw) return null;
    if (!/^\+?[\d\s().-]+$/.test(raw)) return null;

    const isInternational = raw.startsWith("+") || raw.startsWith("00");
    if (!cc && !isInternational) return null;
    let digits = raw.replace(/\D/g, "");
    if (raw.startsWith("00")) digits = digits.slice(2);
    if (!isInternational) {
        while (digits.startsWith("0") && digits.length > 1) digits = digits.slice(1);
        if (!digits.startsWith(cc) || digits.length <= cc.length + 6) {
            digits = `${cc}${digits}`;
        }
    }

    const parsed = parsePhoneNumberFromString(`+${digits}`);
    const phoneType = parsed?.getType();
    if (
        !parsed?.isValid()
        || (cc && parsed.countryCallingCode !== cc)
        || !["MOBILE", "FIXED_LINE_OR_MOBILE"].includes(phoneType)
    ) return null;
    return parsed.number;
};

const normalizeLoginIdentifier = (identifier) => {
    const raw = String(identifier || "").trim();
    if (!raw) return { type: null, value: null };
    if (raw.includes("@")) {
        return { type: "email", value: raw.toLowerCase() };
    }
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 10) {
        return { type: "phone", value: digits.startsWith("+") ? raw : `+${digits}` };
    }
    return { type: "email", value: raw.toLowerCase() };
};

module.exports = { normalizePhone, normalizeLoginIdentifier };
