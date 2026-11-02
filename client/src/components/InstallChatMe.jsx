import { useEffect, useState } from "react";
import { APP_NAME } from "../constants/app";

const DISMISS_KEY = "chatme_install_hint_dismissed";

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches
  || window.navigator.standalone === true;

const InstallChatMe = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISS_KEY) === "1",
  );
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    if (isStandalone() || dismissed) return undefined;

    if (isIos()) {
      setShowIosHint(true);
      return undefined;
    }

    const onBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, [dismissed]);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosHint(false);
  };

  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    dismiss();
  };

  if (dismissed || isStandalone()) return null;
  if (!deferredPrompt && !showIosHint) return null;

  return (
    <aside className="crud-chat-install-banner" role="region" aria-label={`Install ${APP_NAME}`}>
      <div className="crud-chat-install-banner__text">
        <strong>Install {APP_NAME}</strong>
        {showIosHint ? (
          <span>
            Tap Share in Safari, then &quot;Add to Home Screen&quot; to install on your iPhone or iPad.
          </span>
        ) : (
          <span>Add to your home screen or desktop for quick access.</span>
        )}
      </div>
      <div className="crud-chat-install-banner__actions">
        {!showIosHint ? (
          <button type="button" className="crud-chat-install-banner__install" onClick={install}>
            Install
          </button>
        ) : null}
        <button type="button" className="crud-chat-install-banner__dismiss" onClick={dismiss}>
          Not now
        </button>
      </div>
    </aside>
  );
};

export default InstallChatMe;
