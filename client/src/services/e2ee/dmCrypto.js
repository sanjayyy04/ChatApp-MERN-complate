const KEY_STORAGE = "chatme_e2ee_keypair_v1";
const E2EE_PREFERENCE_PREFIX = "chatme_e2ee_enabled_v1:";

export const isE2eeEnabled = (userId) => (
  userId ? localStorage.getItem(`${E2EE_PREFERENCE_PREFIX}${userId}`) !== "false" : false
);

export const setE2eeEnabled = (userId, enabled) => {
  if (!userId) throw new Error("A user is required to save the encryption setting.");
  localStorage.setItem(`${E2EE_PREFERENCE_PREFIX}${userId}`, String(Boolean(enabled)));
};

const bytesToBase64 = (bytes) => {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
};

const base64ToBytes = (value) => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const conversationSalt = (userA, userB) => (
  `chatme-dm:${[String(userA), String(userB)].sort().join(":")}`
);

const loadStoredKeyPair = () => {
  try {
    const raw = localStorage.getItem(KEY_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.privateJwk || !parsed?.publicJwk) return null;
    return parsed;
  } catch {
    return null;
  }
};

const storeKeyPair = (keyPair) => {
  localStorage.setItem(KEY_STORAGE, JSON.stringify(keyPair));
};

export const parseFriendE2eePublicJwk = (friend) => {
  const raw = friend?.e2eePublicKeyJwk;
  if (!raw) return null;
  try {
    const jwk = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (jwk?.kty !== "EC" || !jwk.x || !jwk.y) return null;
    return jwk;
  } catch {
    return null;
  }
};

export const canEncryptWithFriend = (friend) => (
  Boolean(parseFriendE2eePublicJwk(friend) && loadStoredKeyPair())
);

const importPrivateKey = (privateJwk) => (
  crypto.subtle.importKey(
    "jwk",
    privateJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  )
);

const deriveAesKey = async (privateKey, peerPublicJwk, userA, userB) => {
  const peerPublic = await crypto.subtle.importKey(
    "jwk",
    peerPublicJwk,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    [],
  );
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublic },
    privateKey,
    256,
  );
  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode(conversationSalt(userA, userB)),
      info: new TextEncoder().encode("ChatMe-DM-v1"),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

export const ensureLocalE2eeKeys = async (uploadPublicKey) => {
  if (!window.crypto?.subtle) return null;
  let stored = loadStoredKeyPair();
  if (!stored) {
    const keyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveKey", "deriveBits"],
    );
    const privateJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
    const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
    stored = { privateJwk, publicJwk };
    storeKeyPair(stored);
  }
  if (typeof uploadPublicKey === "function") {
    await uploadPublicKey(stored.publicJwk);
  }
  return stored.publicJwk;
};

export const encryptOutgoingText = async (myUserId, friend, plaintext) => {
  const peerPublicJwk = parseFriendE2eePublicJwk(friend);
  const stored = loadStoredKeyPair();
  if (!peerPublicJwk || !stored?.privateJwk) {
    return { text: plaintext, isEncrypted: false };
  }
  const privateKey = await importPrivateKey(stored.privateJwk);
  const aesKey = await deriveAesKey(privateKey, peerPublicJwk, myUserId, friend._id);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new TextEncoder().encode(plaintext),
  );
  const envelope = {
    v: 1,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipher)),
  };
  return { text: JSON.stringify(envelope), isEncrypted: true };
};

export const decryptMessageForThread = async (myUserId, friend, message) => {
  if (!message?.isEncrypted) return message;
  const peerPublicJwk = parseFriendE2eePublicJwk(friend);
  const stored = loadStoredKeyPair();
  if (!peerPublicJwk || !stored?.privateJwk) {
    return {
      ...message,
      text: "🔒 Encrypted message (key unavailable)",
      decryptFailed: true,
    };
  }
  try {
    let envelope;
    try {
      envelope = JSON.parse(message.text);
    } catch {
      throw new Error("Invalid envelope");
    }
    const privateKey = await importPrivateKey(stored.privateJwk);
    const aesKey = await deriveAesKey(privateKey, peerPublicJwk, myUserId, friend._id);
    const plainBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToBytes(envelope.iv),
      },
      aesKey,
      base64ToBytes(envelope.ct),
    );
    const text = new TextDecoder().decode(plainBuffer);
    return { ...message, text, decryptFailed: false };
  } catch {
    return {
      ...message,
      text: "🔒 Unable to decrypt this message",
      decryptFailed: true,
    };
  }
};

export const decryptMessagesForThread = async (myUserId, friend, messages) => (
  Promise.all(messages.map((message) => decryptMessageForThread(myUserId, friend, message)))
);

const getAesKeyForFriend = async (myUserId, friend) => {
  const peerPublicJwk = parseFriendE2eePublicJwk(friend);
  const stored = loadStoredKeyPair();
  if (!peerPublicJwk || !stored?.privateJwk) return null;
  const privateKey = await importPrivateKey(stored.privateJwk);
  return deriveAesKey(privateKey, peerPublicJwk, myUserId, friend._id);
};

export const inferMessageTypeFromMime = (mime) => {
  const value = String(mime || "");
  if (value.startsWith("image/")) return "image";
  if (value.startsWith("video/")) return "video";
  return "file";
};

export const encryptBinaryForFriend = async (myUserId, friend, buffer) => {
  const aesKey = await getAesKeyForFriend(myUserId, friend);
  if (!aesKey) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, buffer);
  const packed = new Uint8Array(iv.length + cipher.byteLength);
  packed.set(iv, 0);
  packed.set(new Uint8Array(cipher), iv.length);
  return packed;
};

export const decryptBinaryForFriend = async (myUserId, friend, packed) => {
  const aesKey = await getAesKeyForFriend(myUserId, friend);
  if (!aesKey || !packed || packed.byteLength <= 12) {
    throw new Error("Cannot decrypt attachment");
  }
  const bytes = packed instanceof Uint8Array ? packed : new Uint8Array(packed);
  const iv = bytes.slice(0, 12);
  const ciphertext = bytes.slice(12);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, ciphertext);
};

export const encryptFileForFriend = async (myUserId, friend, file) => {
  const buffer = await file.arrayBuffer();
  const encrypted = await encryptBinaryForFriend(myUserId, friend, buffer);
  if (!encrypted) return null;
  const originalMime = file.type || "application/octet-stream";
  return {
    blob: new Blob([encrypted], { type: "application/octet-stream" }),
    originalMime,
    originalMessageType: inferMessageTypeFromMime(originalMime),
    fileName: file.name,
  };
};

export const decryptAttachmentToBlob = async (myUserId, friend, message, fetchEncrypted) => {
  if (!message?.isEncrypted || !message.attachmentUrl) return null;
  const packed = await fetchEncrypted(message.attachmentUrl);
  const plainBuffer = await decryptBinaryForFriend(myUserId, friend, packed);
  const mime = message.attachmentMime || "application/octet-stream";
  return new Blob([plainBuffer], { type: mime });
};
