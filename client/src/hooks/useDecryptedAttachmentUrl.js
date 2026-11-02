import { useEffect, useState } from "react";
import { fileUrl } from "../api";
import { decryptAttachmentToBlob } from "../services/e2ee/dmCrypto";

export const useDecryptedAttachmentUrl = (message, friend, userId) => {
  const [src, setSrc] = useState("");

  useEffect(() => {
    if (!message?.attachmentUrl) {
      setSrc("");
      return undefined;
    }
    if (!message.isEncrypted) {
      setSrc(fileUrl(message.attachmentUrl));
      return undefined;
    }
    if (!friend || !userId) {
      setSrc("");
      return undefined;
    }

    let objectUrl = "";
    let cancelled = false;

    const fetchEncrypted = async (relativePath) => {
      const response = await fetch(fileUrl(relativePath), { credentials: "include" });
      if (!response.ok) throw new Error("Download failed");
      return new Uint8Array(await response.arrayBuffer());
    };

    (async () => {
      try {
        const blob = await decryptAttachmentToBlob(userId, friend, message, fetchEncrypted);
        if (cancelled || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (!cancelled) setSrc("");
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    message?._id,
    message?.attachmentUrl,
    message?.isEncrypted,
    message?.attachmentMime,
    friend?._id,
    userId,
  ]);

  return src;
};
