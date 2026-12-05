import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signup, ApiError } from "../api/client.js";
import { isPasswordValid } from "../lib/passwordRules.js";
import {
  PasswordRequirementsList,
  PasswordMatchNote,
  PasswordVisibilityToggle,
} from "../lib/PasswordRequirementsList.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../lib/toast.jsx";

export default function SignUpPage() {
  const navigate = useNavigate();
  const showToast = useToast();
  const { isDark, toggleTheme } = useTheme();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const ready =
    fullName.trim().length > 0 &&
    /.+@.+\..+/.test(email) &&
    isPasswordValid(password) &&
    password === confirmPassword &&
    confirmPassword.length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || !ready) return;
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const { message } = await signup({ email, display_name: fullName.trim(), password });
      setSuccess(`${message} Redirecting to sign in…`);
      showToast("Account created. Redirecting to sign in.", "success");
      setTimeout(() => navigate("/login"), 1500);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not reach the server. Please try again.";
      setError(message);
      showToast(message, "error");
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-background min-h-screen flex flex-col items-center justify-center font-body-md text-on-surface p-4 py-12 relative antialiased">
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
            Create Researcher Account
          </p>
        </div>

        <div className="p-7 space-y-4">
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

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface" htmlFor="fullName">
                Full Name
              </label>
              <input
                className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
                id="fullName"
                placeholder="Dr. Jane Doe"
                required
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError("");
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface" htmlFor="email">
                Institutional Email
              </label>
              <input
                className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
                id="email"
                placeholder="jane@university.edu"
                required
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <input
                  className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 pr-10 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
                  id="password"
                  placeholder="••••••••"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  aria-describedby="password-requirements"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                />
                <PasswordVisibilityToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
              </div>
              <div id="password-requirements" className="pt-1">
                <PasswordRequirementsList password={password} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface" htmlFor="confirmPassword">
                Confirm Password
              </label>
              <div className="relative">
                <input
                  className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 pr-10 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
                  id="confirmPassword"
                  placeholder="••••••••"
                  required
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  aria-describedby="password-match"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError("");
                  }}
                />
                <PasswordVisibilityToggle visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
              </div>
              <PasswordMatchNote password={password} confirm={confirmPassword} />
            </div>

            <div className="pt-2">
              <button
                className="w-full bg-primary hover:bg-primary/90 text-on-primary text-xs font-medium py-2.5 px-4 rounded-xl transition-all flex justify-center items-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer active:scale-[0.99]"
                type="submit"
                disabled={!ready || submitting}
              >
                {submitting && (
                  <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                )}
                <span>{submitting ? "Creating account…" : "Create Account"}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="px-7 py-4 bg-surface-container-low/60 border-t border-outline-variant/50 text-center">
          <p className="text-xs text-on-surface-variant">
            Already have an account?{" "}
            <Link className="text-primary hover:underline font-medium ml-1" to="/login">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
