import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login, ApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../lib/toast.jsx";

export default function LoginPage() {
  const { setUser, loginAsGuest } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const showToast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("propagate:justLoggedOut")) {
      sessionStorage.removeItem("propagate:justLoggedOut");
      showToast("You've been signed out.", "info");
    }
    if (sessionStorage.getItem("propagate:accountDeleted")) {
      sessionStorage.removeItem("propagate:accountDeleted");
      showToast("Your account has been deleted.", "info");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const user = await login({ email, password, remember_device: rememberDevice });
      setUser(user);
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : "/workspace");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.status === 429
            ? `${err.message}${err.retryAfterSeconds ? ` Try again in ${err.retryAfterSeconds}s.` : ""}`
            : err.message
          : "Could not reach the server. Please try again.";
      setError(message);
      showToast(message, "error");
      setSubmitting(false);
    }
  }

  async function handleGuestLogin() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await loginAsGuest();
      showToast("Continuing as Guest Researcher.", "info");
      navigate("/workspace");
    } catch {
      showToast("Could not start guest session.", "error");
    } finally {
      setSubmitting(false);
    }
  }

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
            Misinformation Cascade Research Platform
          </p>
        </div>

        <div className="p-7 space-y-5">
          {/* Demo Account Box */}
          <div className="p-3.5 bg-surface-container-low/70 rounded-xl border border-outline-variant/60 text-xs">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="font-semibold text-primary flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <span className="material-symbols-outlined text-[15px]">science</span>
                Demo Researcher
              </span>
              <button
                type="button"
                className="text-[11px] bg-primary hover:bg-primary/90 text-on-primary font-medium px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                onClick={() => {
                  setEmail("researcher@example.com");
                  setPassword("SecurePassword123!");
                  setError("");
                }}
              >
                Fill Credentials
              </button>
            </div>
            <p className="text-[11px] text-on-surface-variant font-code-sm">
              researcher@example.com &bull; SecurePassword123!
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2" role="alert">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface" htmlFor="email">
                Institutional Email
              </label>
              <input
                className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl px-3.5 py-2.5 text-xs text-on-surface placeholder-outline transition-colors focus:outline-none"
                id="email"
                name="email"
                placeholder="researcher@example.com"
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
                  name="password"
                  placeholder="Enter your password"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-outline-variant text-primary focus:ring-primary"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                />
                <span>Remember device</span>
              </label>
              <Link
                className="text-primary hover:underline font-medium"
                to="/reset-password"
              >
                Forgot password?
              </Link>
            </div>

            <div className="pt-2 space-y-2.5">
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
                <span>{submitting ? "Signing in…" : "Sign In to Workspace"}</span>
              </button>

              <div className="flex items-center gap-3 my-1">
                <div className="h-[1px] flex-1 bg-outline-variant/60"></div>
                <span className="text-[10px] font-code-sm text-on-surface-variant uppercase tracking-wider">or</span>
                <div className="h-[1px] flex-1 bg-outline-variant/60"></div>
              </div>

              <button
                type="button"
                onClick={handleGuestLogin}
                disabled={submitting}
                className="w-full bg-surface-container-low hover:bg-surface-container border border-outline-variant/70 text-on-surface text-xs font-medium py-2.5 px-4 rounded-xl transition-all flex justify-center items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant">person_outline</span>
                <span>Continue as Guest Researcher</span>
              </button>
            </div>
          </form>
        </div>

        <div className="px-7 py-4 bg-surface-container-low/60 border-t border-outline-variant/50 text-center">
          <p className="text-xs text-on-surface-variant">
            Need research access?{" "}
            <Link className="text-primary hover:underline font-medium ml-1" to="/sign-up">
              Create an Account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
