import test from "node:test";
import assert from "node:assert/strict";
import { isE2eeEnabled, setE2eeEnabled } from "../src/services/e2ee/dmCrypto.js";

test("end-to-end encryption preference defaults on and is isolated by account", () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    },
  });

  try {
    assert.equal(isE2eeEnabled("alice"), true);
    assert.equal(isE2eeEnabled("bob"), true);

    setE2eeEnabled("alice", false);

    assert.equal(isE2eeEnabled("alice"), false);
    assert.equal(isE2eeEnabled("bob"), true);

    setE2eeEnabled("alice", true);
    assert.equal(isE2eeEnabled("alice"), true);
  } finally {
    if (originalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
});
