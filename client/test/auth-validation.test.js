import test from "node:test";
import assert from "node:assert/strict";
import {
  validateEmail,
  validatePassword,
  validatePhoneDigits,
} from "../src/utils/authValidation.js";

test("email validation rejects malformed local parts and domain labels", () => {
  assert.equal(validateEmail("person+chat@example.com"), null);
  assert.notEqual(validateEmail("person..name@example.com"), null);
  assert.notEqual(validateEmail("person@-example.com"), null);
});

test("registration passwords allow passphrases but require 15 characters", () => {
  assert.notEqual(validatePassword("short-password", { register: true }), null);
  assert.equal(validatePassword("correct horse battery", { register: true }), null);
  assert.notEqual(validatePassword("a".repeat(73), { register: true }), null);
  assert.equal(validatePassword("😀".repeat(15), { register: true }), null);
  assert.equal(validatePassword("legacy123", { register: false }), null);
});

test("phone validation checks number validity and the selected calling code", () => {
  assert.equal(validatePhoneDigits("9876543210", "91"), null);
  assert.notEqual(validatePhoneDigits("1234567890", "91"), null);
  assert.notEqual(validatePhoneDigits("+447911123456", "91"), null);
});
