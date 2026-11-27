import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { API_URL } from "../api";
import { GOOGLE_CLIENT_ID } from "../constants/app";
import { fetchGoogleNonce } from "../services/googleAuth";

const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client";

const GoogleSignInButton = ({ onCredential, disabled = false }) => {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const nonceRef = useRef(null);
  const [scriptError, setScriptError] = useState(false);
  const [nonceLoading, setNonceLoading] = useState(true);
  const [nonceError, setNonceError] = useState("");
  const [challengeReady, setChallengeReady] = useState(false);
  const clientId = GOOGLE_CLIENT_ID;

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return undefined;
    const buttonContainer = containerRef.current;
    if (!buttonContainer) return undefined;
    let active = true;
    const renderGoogleButton = () => {
      if (!active || !nonceRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce: nonceRef.current,
        callback: async (response) => {
          const nonce = nonceRef.current;
          nonceRef.current = null;
          setChallengeReady(false);
          const succeeded = await callbackRef.current(response?.credential || null, nonce);
          if (!active) return;
          if (!succeeded) {
            setNonceError("Google sign-in did not complete. Reload this page to try again.");
          }
        },
        ux_mode: "popup",
      });
      buttonContainer.replaceChildren();
      window.google.accounts.id.renderButton(buttonContainer, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: Math.min(buttonContainer.clientWidth, 380),
        logo_alignment: "left",
      });
    };

    const loadChallenge = async () => {
      try {
        const response = await fetchGoogleNonce(axios, API_URL);
        if (!active) return;
        nonceRef.current = response.data?.nonce || null;
        if (!nonceRef.current) throw new Error("Missing Google sign-in challenge.");
        setChallengeReady(true);
        setNonceLoading(false);
        setNonceError("");
        renderGoogleButton();
      } catch {
        if (!active) return;
        setNonceLoading(false);
        setNonceError("Google sign-in could not be prepared. Please try again later.");
      }
    };

    const onScriptLoad = () => renderGoogleButton();
    const onScriptError = () => {
      if (active) setScriptError(true);
    };

    let script = document.querySelector(`script[src="${GOOGLE_SCRIPT_URL}"]`);
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else if (script) {
      script.addEventListener("load", onScriptLoad, { once: true });
      script.addEventListener("error", onScriptError, { once: true });
    } else {
      script = document.createElement("script");
      script.src = GOOGLE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = onScriptLoad;
      script.onerror = onScriptError;
      document.head.appendChild(script);
    }

    loadChallenge();

    return () => {
      active = false;
      buttonContainer.replaceChildren();
    };
  }, [clientId]);

  if (!clientId) {
    return (
      <p className="chatme-auth-google-note" role="status">
        Google sign-in is unavailable until it is configured.
      </p>
    );
  }

  const buttonDisabled = disabled || nonceLoading || !challengeReady;
  return (
    <div
      className={`chatme-auth-google${buttonDisabled ? " chatme-auth-google--disabled" : ""}`}
      aria-busy={buttonDisabled}
    >
      <div ref={containerRef} className="chatme-auth-google__button" />
      {nonceLoading ? <p className="chatme-auth-google-note" role="status">Preparing Google sign-in…</p> : null}
      {scriptError ? (
        <p className="chatme-auth-google-note" role="alert">
          Google sign-in could not load. Check your connection and try again.
        </p>
      ) : null}
      {nonceError ? <p className="chatme-auth-google-note" role="alert">{nonceError}</p> : null}
    </div>
  );
};

export default GoogleSignInButton;
