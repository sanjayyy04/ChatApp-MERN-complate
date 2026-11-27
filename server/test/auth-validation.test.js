const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEmail, validatePassword } = require("../utils/authValidation");
const { normalizePhone } = require("../utils/phoneNormalize");

test("server email validation rejects malformed local parts and domain labels", () => {
    assert.equal(validateEmail("person+chat@example.com"), null);
    assert.notEqual(validateEmail("person..name@example.com"), null);
    assert.notEqual(validateEmail("person@-example.com"), null);
});

test("server registration password policy accepts long passphrases", () => {
    assert.notEqual(validatePassword("short-password"), null);
    assert.equal(validatePassword("correct horse battery"), null);
    assert.notEqual(validatePassword("a".repeat(73)), null);
    assert.equal(validatePassword("😀".repeat(15)), null);
    assert.notEqual(validatePassword(123456789012345), null);
});

test("phone normalization validates country calling code and number", () => {
    assert.equal(normalizePhone("91", "9876543210"), "+919876543210");
    assert.equal(normalizePhone("91", "1234567890"), null);
    assert.equal(normalizePhone("91", "+447911123456"), null);
    assert.equal(normalizePhone("", "+447911123456"), "+447911123456");
    assert.equal(normalizePhone("", "07911123456"), null);
});
