import test from "node:test";
import assert from "node:assert/strict";
import { fetchGoogleNonce, postGoogleCredential } from "../src/services/googleAuth.js";
import { getSafeAuthRedirect } from "../src/utils/authRedirect.js";
import { validateLoginForm, validateRegistrationForm } from "../src/utils/authValidation.js";

test("Google sign-in sends only the credential and nonce with cookies enabled", async () => {
  let request;
  const httpClient = {
    post: async (...args) => {
      request = args;
      return { data: { message: "Google sign-in successful." } };
    },
  };

  const response = await postGoogleCredential(
    httpClient,
    "https://api.chatme.example",
    "signed-id-token",
    "one-time-nonce",
  );

  assert.equal(response.data.message, "Google sign-in successful.");
  assert.deepEqual(request, [
    "https://api.chatme.example/api/auth/google",
    { credential: "signed-id-token", nonce: "one-time-nonce" },
    { withCredentials: true },
  ]);
});

test("Google sign-in requests a server-generated nonce using credentialed cookies", async () => {
  let request;
  const httpClient = {
    get: async (...args) => {
      request = args;
      return { data: { nonce: "server-generated-nonce" } };
    },
  };
  const response = await fetchGoogleNonce(httpClient, "https://api.chatme.example");

  assert.equal(response.data.nonce, "server-generated-nonce");
  assert.deepEqual(request, [
    "https://api.chatme.example/api/auth/google/nonce",
    { withCredentials: true },
  ]);
});

test("Google sign-in rejects missing credentials and propagates authentication failures", async () => {
  assert.throws(
    () => postGoogleCredential({ post() {} }, "", "signed-id-token", ""),
    /credential and nonce/,
  );
  const failure = new Error("Google credential rejected.");
  await assert.rejects(
    postGoogleCredential({ post: async () => { throw failure; } }, "", "signed-id-token", "nonce"),
    failure,
  );
});

test("login and registration forms validate invalid credentials inline", () => {
  assert.deepEqual(validateLoginForm({ identifier: "", password: "tiny" }), {
    identifier: "Email or mobile number is required.",
    password: "Password must be at least 8 characters.",
  });
  const registrationErrors = validateRegistrationForm({
    userName: "bad name",
    name: "",
    email: "not-an-email",
    phone: "12",
    password: "weak",
  });
  assert.ok(registrationErrors.userName);
  assert.ok(registrationErrors.name);
  assert.ok(registrationErrors.email);
  assert.ok(registrationErrors.phone);
  assert.ok(registrationErrors.password);
});

test("post-auth redirects remain on the application origin", () => {
  assert.equal(getSafeAuthRedirect("/groups?invite=abc", "https://chatme.example"), "/groups?invite=abc");
  assert.equal(getSafeAuthRedirect("//attacker.example", "https://chatme.example"), "/chats");
  assert.equal(getSafeAuthRedirect("https://attacker.example/path", "https://chatme.example"), "/chats");
});
