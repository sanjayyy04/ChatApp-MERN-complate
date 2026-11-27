import React, { useCallback, useContext, useState } from "react";
import { FaEye, FaEyeLowVision } from "react-icons/fa6";
import axios from "axios";
import { toast } from "react-toastify";
import { UserContext } from "../context/UserContext";
import { API_URL } from "../api";
import { setAuthToken } from "../services/authToken";
import { postGoogleCredential } from "../services/googleAuth";
import { getSafeAuthRedirect } from "../utils/authRedirect";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import GoogleSignInButton from "./GoogleSignInButton";
import {
  validateLoginForm,
  validateRegistrationForm,
} from "../utils/authValidation";

const COUNTRY_CODES = [
  { code: "91", label: "India (+91)" },
  { code: "1", label: "US / Canada (+1)" },
  { code: "44", label: "UK (+44)" },
  { code: "61", label: "Australia (+61)" },
  { code: "971", label: "UAE (+971)" },
];

const emptyForm = {
  countryCode: "91",
  userName: "",
  name: "",
  email: "",
  phone: "",
  password: "",
  identifier: "",
};

const RegForm = ({ initialMode = "login" }) => {
  const { setUser } = useContext(UserContext);
  const [isRegistering, setIsRegistering] = useState(initialMode === "register");
  const [formData, setFormData] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get("redirect") || "/chats";

  const finishSignIn = useCallback(async (response) => {
    if (response.data?.token) setAuthToken(response.data.token);
    const profileResponse = await axios.get(`${API_URL}/api/profile`, { withCredentials: true });
    setUser(profileResponse.data.data);
    navigate(getSafeAuthRedirect(redirectPath, window.location.origin), { replace: true });
  }, [navigate, redirectPath, setUser]);

  const handleGoogleCredential = useCallback(async (credential, nonce) => {
    if (!credential || !nonce) {
      setFormError("Google sign-in was cancelled or did not return a credential.");
      return false;
    }

    setFormError("");
    setGoogleSubmitting(true);
    try {
      const response = await postGoogleCredential(axios, API_URL, credential, nonce);
      await finishSignIn(response);
      toast.success(response.data.message);
      return true;
    } catch (error) {
      setFormError(error.response?.data?.message || "Google sign-in failed. Please try again.");
      return false;
    } finally {
      setGoogleSubmitting(false);
    }
  }, [finishSignIn]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setFieldErrors((previous) => {
      if (!previous[name]) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
    setFormError("");
  };

  const renderFieldError = (name) => {
    const message = fieldErrors[name];
    return message ? (
      <p className="chatme-auth-field-error" id={`${name}-error`} role="alert">
        {message}
      </p>
    ) : null;
  };

  const toggleRegisterMode = () => {
    const nextRegisterMode = !isRegistering;
    setIsRegistering(nextRegisterMode);
    setFieldErrors({});
    setFormError("");
    setFormData((previous) => ({
      ...emptyForm,
      countryCode: previous.countryCode || "91",
      identifier: previous.identifier || previous.email || "",
      password: previous.password || "",
    }));
    const query = location.search;
    navigate(`${nextRegisterMode ? "/reg" : "/login"}${query}`, { replace: true });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = isRegistering
      ? validateRegistrationForm(formData)
      : validateLoginForm(formData);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please correct the highlighted fields.");
      return;
    }

    setFieldErrors({});
    setFormError("");
    setSubmitting(true);
    try {
      const response = isRegistering
        ? await axios.post(
          `${API_URL}/api/auth/register`,
          {
            userName: formData.userName,
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
            countryCode: formData.countryCode || "91",
            password: formData.password,
          },
          { withCredentials: true },
        )
        : await axios.post(
          `${API_URL}/api/auth/login/start`,
          { identifier: formData.identifier, password: formData.password },
          { withCredentials: true },
        );
      await finishSignIn(response);
      toast.success(response.data.message);
    } catch (error) {
      const status = error.response?.status;
      const wait = error.response?.data?.retryAfterSeconds;
      if (status === 429 && wait) {
        setFormError(`Too many attempts. Wait ${wait}s and try again.`);
      } else {
        setFormError(error.response?.data?.message || (isRegistering ? "Registration failed." : "Login failed."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="chatme-auth-card crud-chat-auth-form">
      <p className="chatme-auth-kicker">{isRegistering ? "Get started" : "Welcome back"}</p>
      <h2 className="crud-chat-auth-form__title">
        {isRegistering ? "Create your account" : "Sign in to ChatMe"}
      </h2>
      <p className="chatme-auth-subtitle">
        {isRegistering
          ? "A few details and you’re ready to connect."
          : "Your conversations are right where you left them."}
      </p>

      {redirectPath.includes("invite=") ? (
        <p className="crud-chat-auth-form__invite-hint">
          Sign in or create an account to accept this group invitation.
        </p>
      ) : null}

      <form className="chatme-auth-fields" onSubmit={handleSubmit} noValidate>
        {isRegistering ? (
          <>
            <div className="chatme-auth-field">
              <label htmlFor="userName">Username</label>
              <input
                id="userName"
                className={`form-control crud-chat-auth-form__input${fieldErrors.userName ? " crud-chat-auth-form__input--invalid" : ""}`}
                name="userName"
                autoComplete="username"
                value={formData.userName}
                onChange={handleChange}
                aria-invalid={Boolean(fieldErrors.userName)}
                aria-describedby={fieldErrors.userName ? "userName-error" : undefined}
                required
              />
              {renderFieldError("userName")}
            </div>
            <div className="chatme-auth-field">
              <label htmlFor="name">Full name</label>
              <input
                id="name"
                className={`form-control crud-chat-auth-form__input${fieldErrors.name ? " crud-chat-auth-form__input--invalid" : ""}`}
                name="name"
                autoComplete="name"
                value={formData.name}
                onChange={handleChange}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                required
              />
              {renderFieldError("name")}
            </div>
            <div className="chatme-auth-field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                className={`form-control crud-chat-auth-form__input${fieldErrors.email ? " crud-chat-auth-form__input--invalid" : ""}`}
                type="email"
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                required
              />
              {renderFieldError("email")}
            </div>
            <div className="chatme-auth-field">
              <label htmlFor="phone">Mobile number</label>
              <div className="crud-chat-auth-form__phone-row">
                <select
                  className="form-select crud-chat-auth-form__country"
                  name="countryCode"
                  value={formData.countryCode}
                  onChange={handleChange}
                  aria-label="Country code"
                >
                  {COUNTRY_CODES.map((item) => (
                    <option key={item.code} value={item.code}>{item.label}</option>
                  ))}
                </select>
                <input
                  id="phone"
                  className={`form-control crud-chat-auth-form__input crud-chat-auth-form__phone${fieldErrors.phone ? " crud-chat-auth-form__input--invalid" : ""}`}
                  type="tel"
                  name="phone"
                  autoComplete="tel-national"
                  inputMode="numeric"
                  value={formData.phone}
                  onChange={handleChange}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
                  required
                />
              </div>
              {renderFieldError("phone")}
            </div>
          </>
        ) : (
          <div className="chatme-auth-field">
            <label htmlFor="identifier">Email or mobile number</label>
            <input
              id="identifier"
              className={`form-control crud-chat-auth-form__input${fieldErrors.identifier ? " crud-chat-auth-form__input--invalid" : ""}`}
              type="text"
              name="identifier"
              autoComplete="username"
              value={formData.identifier}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.identifier)}
              aria-describedby={fieldErrors.identifier ? "identifier-error" : undefined}
              required
            />
            {renderFieldError("identifier")}
          </div>
        )}

        <div className="chatme-auth-field">
          <label htmlFor="password">Password</label>
          <div className="crud-chat-password-wrap">
            <input
              id="password"
              className={`form-control crud-chat-auth-form__input${fieldErrors.password ? " crud-chat-auth-form__input--invalid" : ""}`}
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete={isRegistering ? "new-password" : "current-password"}
              minLength={isRegistering ? 15 : 8}
              maxLength={128}
              value={formData.password}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              required
            />
            <button
              type="button"
              className="crud-chat-password-toggle"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((current) => !current)}
            >
              {showPassword ? <FaEyeLowVision aria-hidden="true" /> : <FaEye aria-hidden="true" />}
            </button>
          </div>
          {isRegistering ? <small className="chatme-auth-hint">Use at least 15 characters (maximum 72 UTF-8 bytes). A memorable passphrase is okay.</small> : null}
          {renderFieldError("password")}
        </div>

        {formError ? <p className="chatme-auth-error" role="alert">{formError}</p> : null}

        <button
          className="btn btn-primary crud-chat-auth-form__submit"
          type="submit"
          disabled={submitting || googleSubmitting}
        >
          {submitting ? "Please wait…" : isRegistering ? "Create account" : "Sign in"}
        </button>
      </form>

      <div className="chatme-auth-divider"><span>or continue with</span></div>
      <GoogleSignInButton
        onCredential={handleGoogleCredential}
        disabled={submitting || googleSubmitting}
      />

      <p className="chatme-auth-switch">
        {isRegistering ? "Already have an account?" : "New to ChatMe?"}
        {" "}
        <button type="button" onClick={toggleRegisterMode}>
          {isRegistering ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
};

export default RegForm;
