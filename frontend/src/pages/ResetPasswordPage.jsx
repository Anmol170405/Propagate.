import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { requestPasswordReset, confirmPasswordReset, ApiError } from "../api/client.js";
import { isPasswordValid } from "../lib/passwordRules.js";
import {
  PasswordRequirementsList,
  PasswordMatchNote,
  PasswordVisibilityToggle,
} from "../lib/PasswordRequirementsList.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../lib/toast.jsx";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const showToast = useToast();
  const { isDark, toggleTheme } = useTheme();

  // "request" (no token -- real default) | "active" | "success" | "error"
  const [view, setView] = useState(token ? "active" : "request");
  const [errorDetail, setErrorDetail] = useState(
    "This password reset link has expired or is no longer valid. Please request a new link to reset your password.",
  );

  return (
    <div className="bg-background min-h-screen flex flex-col items-center justify-center font-body-md text-on-surface p-4 relative antialiased">
      {/* Top right theme toggle */}
      <div className="absolute top-4 right-4 z-10">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-9 h-9 rounded-lg border border-outline-variant/60 hover:border-outline text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container transition-all flex items-center justify-center cursor-pointer"
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          <span className="material-symbols-outlined text-[19px]">
            {isDark ? "light_mode" : "dark_mode"}
          </span>
        </button>
      </div>

      <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant/70 shadow-sm rounded-2xl overflow-hidden flex flex-col">
        {/* Brand Header */}
        <div className="px-8 pt-8 pb-6 border-b border-outline-variant/50 flex flex-col items-center text-center">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
            <span className="material-symbols-outlined text-2xl">account_tree</span>
          </div>
          <div className="flex items-center gap-1.5 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-on-surface">Propagate</h1>
            <span className="text-[10px] font-code-sm uppercase px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-medium">
              GNN
            </span>
          </div>
          <p className="text-xs text-on-surface-variant font-medium">
            Account Recovery
          </p>
        </div>

        <div className="p-7">
          {view === "request" && <RequestView showToast={showToast} />}
          {view === "active" && (
            <ActiveView
              token={token}
              showToast={showToast}
              onSuccess={() => setView("success")}
              onInvalidToken={(message) => {
                setErrorDetail(message);
                setView("error");
              }}
            />
          )}
          {view === "success" && <SuccessView navigate={navigate} />}
          {view === "error" && <ErrorView detail={errorDetail} navigate={navigate} />}
        </div>
      </div>
    </div>
  );
}

function RequestView({ showToast }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const { message } = await requestPasswordReset(email.trim());
      setSuccess(
        `${message} (For local development, verify the backend console log for the generated reset token).`,
      );
      showToast("Reset request submitted.", "success");
      setEmail("");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not reach the server.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-center mb-2">
        <h2 className="text-base font-semibold text-on-surface mb-1">Reset Password</h2>
        <p className="text-xs text-on-surface-variant">
          Enter your institutional email to receive a password reset token.
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2" role="alert">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2" role="status">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>{success}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface" htmlFor="request-email">
            Account Email
          </label>
          <input
            className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
            id="request-email"
            placeholder="researcher@example.com"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <button
          className="w-full bg-primary hover:bg-primary/90 text-on-primary text-xs font-medium py-2.5 px-4 rounded-xl transition-all flex justify-center items-center gap-2 shadow-xs disabled:opacity-60 cursor-pointer active:scale-[0.99]"
          type="submit"
          disabled={submitting}
        >
          {submitting && (
            <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">
              progress_activity
            </span>
          )}
          <span>{submitting ? "Sending…" : "Send Reset Link"}</span>
        </button>

        <Link
          className="w-full border border-outline-variant/70 hover:border-outline text-on-surface text-xs font-medium py-2.5 px-4 rounded-xl transition-colors flex justify-center items-center gap-2 text-center"
          to="/login"
        >
          Return to Sign In
        </Link>
      </form>
    </div>
  );
}

function ActiveView({ token, showToast, onSuccess, onInvalidToken }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const ready = isPasswordValid(newPassword) && newPassword === confirmPassword && confirmPassword.length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || !ready) return;
    setError("");
    setSubmitting(true);
    try {
      await confirmPasswordReset(token, newPassword);
      showToast("Password updated.", "success");
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        onInvalidToken(err.message);
        return;
      }
      const msg = err instanceof ApiError ? err.message : "Could not reach the server.";
      setError(msg);
      showToast(msg, "error");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-center mb-2">
        <h2 className="text-base font-semibold text-on-surface mb-1">Set New Password</h2>
        <p className="text-xs text-on-surface-variant">
          Enter a new secure password for your Propagate account.
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2" role="alert">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface" htmlFor="new-password">
            New Password
          </label>
          <div className="relative">
            <input
              className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 pr-10 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
              id="new-password"
              placeholder="Enter new password"
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setError("");
              }}
            />
            <PasswordVisibilityToggle visible={showNew} onToggle={() => setShowNew((v) => !v)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-on-surface" htmlFor="confirm-password">
            Confirm New Password
          </label>
          <div className="relative">
            <input
              className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 pr-10 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
              id="confirm-password"
              placeholder="Confirm new password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError("");
              }}
            />
            <PasswordVisibilityToggle visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
          </div>
          <PasswordMatchNote password={newPassword} confirm={confirmPassword} />
        </div>

        <div className="bg-surface-container-low/60 p-3.5 border border-outline-variant/50 rounded-xl mt-2 text-xs">
          <p className="font-semibold text-on-surface text-[11px] mb-2 uppercase tracking-wider">
            Password Requirements:
          </p>
          <PasswordRequirementsList password={newPassword} />
        </div>

        <button
          className="w-full bg-primary hover:bg-primary/90 text-on-primary text-xs font-medium py-2.5 px-4 rounded-xl transition-all flex justify-center items-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer active:scale-[0.99] mt-3"
          type="submit"
          disabled={!ready || submitting}
        >
          {submitting && (
            <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">
              progress_activity
            </span>
          )}
          <span>{submitting ? "Updating…" : "Update Password"}</span>
        </button>

        <Link
          className="w-full border border-outline-variant/70 hover:border-outline text-on-surface text-xs font-medium py-2.5 px-4 rounded-xl transition-colors flex justify-center items-center gap-2 text-center"
          to="/login"
        >
          Cancel
        </Link>
      </form>
    </div>
  );
}

function SuccessView({ navigate }) {
  return (
    <div className="p-4 py-8 flex flex-col gap-4 items-center text-center">
      <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-2">
        <span className="material-symbols-outlined text-3xl">check_circle</span>
      </div>
      <h2 className="text-base font-bold text-on-surface">Password Reset Complete</h2>
      <p className="text-xs text-on-surface-variant leading-relaxed">
        Your password has been successfully updated. You can now use your new credentials to access your workspace.
      </p>
      <button
        className="w-full bg-primary hover:bg-primary/90 text-on-primary text-xs font-medium py-2.5 px-4 rounded-xl transition-all shadow-xs mt-3 cursor-pointer"
        type="button"
        onClick={() => navigate("/login")}
      >
        Proceed to Sign In
      </button>
    </div>
  );
}

function ErrorView({ detail, navigate }) {
  return (
    <div className="p-4 py-8 flex flex-col gap-4 items-center text-center">
      <div className="w-14 h-14 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mb-2">
        <span className="material-symbols-outlined text-3xl">error</span>
      </div>
      <h2 className="text-base font-bold text-on-surface">Link Expired or Invalid</h2>
      <p className="text-xs text-on-surface-variant leading-relaxed">{detail}</p>
      <button
        className="w-full border border-outline-variant/70 hover:border-outline text-on-surface text-xs font-medium py-2.5 px-4 rounded-xl transition-colors mt-3 cursor-pointer"
        type="button"
        onClick={() => navigate("/login")}
      >
        Return to Sign In
      </button>
    </div>
  );
}
