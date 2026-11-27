export const APP_NAME = "ChatMe";
export const APP_LOGO_SRC = `${import.meta.env.BASE_URL}${encodeURIComponent("Chat Me Logo.png")}`;

/** Public Google Identity Services client ID. Env overrides this for local/staging. */
export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID
  || "948127831720-cqpk9a61p2ittr9u6cbn7pbe8bjfonq4.apps.googleusercontent.com";

export const APP_DEFAULT_STATUS = `Hey there! I am using ${APP_NAME}.`;
