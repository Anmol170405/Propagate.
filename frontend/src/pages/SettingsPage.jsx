import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteAccount, ApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../lib/toast.jsx";
import Sidebar from "../components/Sidebar.jsx";
import { ThemeToggle, NotificationsControl, MoreControl } from "../components/ShellControls.jsx";

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme, isDark } = useTheme();
  const navigate = useNavigate();
  const showToast = useToast();

  const [activeTab, setActiveTab] = useState("account"); // "account" | "appearance" | "accessibility"
  const [deleting, setDeleting] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Accessible preferences saved in localStorage
  const [defaultTableGraph, setDefaultTableGraph] = useState(() => {
    return localStorage.getItem("propagate:pref:table_graph") === "1";
  });
  const [reducedMotion, setReducedMotion] = useState(() => {
    return localStorage.getItem("propagate:pref:reduced_motion") === "1";
  });

  function handleToggleTableGraph() {
    const next = !defaultTableGraph;
    setDefaultTableGraph(next);
    localStorage.setItem("propagate:pref:table_graph", next ? "1" : "0");
    showToast(`Graph preference set to ${next ? "Accessible Table" : "Interactive Graph"}.`, "info");
  }

  function handleToggleReducedMotion() {
    const next = !reducedMotion;
    setReducedMotion(next);
    localStorage.setItem("propagate:pref:reduced_motion", next ? "1" : "0");
    showToast(`Reduced motion ${next ? "enabled" : "disabled"}.`, "info");
  }

  async function handleDelete() {
    if (deleting) return;
    const confirmed = window.confirm(
      "This will permanently delete your Propagate account and cannot be undone. Are you sure?",
    );
    if (!confirmed) return;

    setDeleting(true);
    try {
      await deleteAccount();
      showToast("Account deleted.", "info");
      sessionStorage.setItem("propagate:accountDeleted", "1");
      navigate("/login");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not reach the server.";
      showToast(msg, "error");
      setDeleting(false);
    }
  }

  return (
    <div className="flex min-h-screen overflow-hidden antialiased bg-background text-on-background">
      <Sidebar
        onNewAnalysis={() => navigate("/workspace")}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <main className="ml-0 md:ml-64 flex-1 flex flex-col h-screen overflow-hidden relative bg-surface-container-low/50">
        <header className="bg-surface/80 backdrop-blur-md border-b border-outline-variant/60 flex justify-between items-center px-4 sm:px-6 w-full sticky top-0 z-30 h-16 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden w-8 h-8 rounded-lg border border-outline-variant/60 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <span className="material-symbols-outlined text-[19px]">menu</span>
            </button>
            <h2 className="font-semibold text-sm text-on-surface truncate">Platform Settings</h2>
            <span className="h-4 w-[1px] bg-outline-variant/60 hidden sm:block"></span>
            <span className="text-[11px] font-code-sm text-on-surface-variant hidden sm:block">
              {activeTab === "account"
                ? "Account & Credentials"
                : activeTab === "appearance"
                  ? "Theme & Appearance"
                  : "Accessibility & Display"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <NotificationsControl />
            <MoreControl />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 relative">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 md:gap-8">
            {/* Navigation Tabs */}
            <nav className="flex flex-row md:flex-col overflow-x-auto gap-2 md:gap-1.5 pb-2 md:pb-0 md:sticky top-0 self-start shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("account")}
                className={`shrink-0 md:w-full text-left px-3.5 py-2.5 rounded-lg font-medium text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                  activeTab === "account"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">person</span>
                <span>Account Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("appearance")}
                className={`shrink-0 md:w-full text-left px-3.5 py-2.5 rounded-lg font-medium text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                  activeTab === "appearance"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">palette</span>
                <span>Appearance &amp; Theme</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("accessibility")}
                className={`shrink-0 md:w-full text-left px-3.5 py-2.5 rounded-lg font-medium text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                  activeTab === "accessibility"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">accessibility_new</span>
                <span>Accessibility &amp; UI</span>
              </button>
            </nav>

            {/* Tab Contents */}
            <div className="space-y-8">
              {activeTab === "account" && (
                <>
                  <section className="bg-surface-container-lowest border border-outline-variant/70 rounded-xl p-6 shadow-xs space-y-6">
                    <div className="border-b border-outline-variant/50 pb-4">
                      <div className="flex items-center gap-2.5 mb-1">
                        <span className="material-symbols-outlined text-primary text-[20px]">badge</span>
                        <h3 className="font-semibold text-base text-on-surface">Account Details</h3>
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        Your authenticated researcher profile and role assignments.
                      </p>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="bg-surface-container-low/60 p-3.5 rounded-lg border border-outline-variant/40">
                        <dt className="text-on-surface-variant font-medium text-[11px] mb-1">Display Name</dt>
                        <dd className="text-on-surface font-semibold text-sm">{user?.display_name || "—"}</dd>
                      </div>
                      <div className="bg-surface-container-low/60 p-3.5 rounded-lg border border-outline-variant/40">
                        <dt className="text-on-surface-variant font-medium text-[11px] mb-1">Email Address</dt>
                        <dd className="text-on-surface font-semibold text-sm">{user?.email || "—"}</dd>
                      </div>
                      <div className="bg-surface-container-low/60 p-3.5 rounded-lg border border-outline-variant/40">
                        <dt className="text-on-surface-variant font-medium text-[11px] mb-1">Platform Role</dt>
                        <dd className="text-on-surface font-semibold text-sm capitalize flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-primary" />
                          {user?.role || "user"}
                        </dd>
                      </div>
                      <div className="bg-surface-container-low/60 p-3.5 rounded-lg border border-outline-variant/40">
                        <dt className="text-on-surface-variant font-medium text-[11px] mb-1">Member Since</dt>
                        <dd className="text-on-surface font-code-sm text-xs mt-0.5">
                          {user?.created_at
                            ? new Date(user.created_at).toLocaleDateString(undefined, {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  {/* Danger Zone */}
                  <section className="bg-surface-container-lowest border border-rose-500/30 rounded-xl p-6 shadow-xs space-y-4">
                    <div className="border-b border-rose-500/20 pb-3">
                      <h3 className="font-semibold text-sm text-rose-500 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[17px]">warning</span>
                        Danger Zone
                      </h3>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-on-surface">Delete Account</p>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          Permanently delete your profile and private case history. This action cannot be reversed.
                        </p>
                      </div>
                      <button
                        className="px-4 py-2 border border-rose-500/50 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg text-xs font-medium transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                        type="button"
                        disabled={deleting}
                        onClick={handleDelete}
                      >
                        {deleting ? "Deleting…" : "Delete Account"}
                      </button>
                    </div>
                  </section>
                </>
              )}

              {activeTab === "appearance" && (
                <section className="bg-surface-container-lowest border border-outline-variant/70 rounded-xl p-6 shadow-xs space-y-6">
                  <div className="border-b border-outline-variant/50 pb-4">
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="material-symbols-outlined text-primary text-[20px]">palette</span>
                      <h3 className="font-semibold text-base text-on-surface">Theme &amp; Visual Style</h3>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      Choose how Propagate looks and adapts to your system preferences.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* System Option */}
                    <button
                      type="button"
                      onClick={() => setTheme("system")}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        theme === "system"
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-outline-variant/70 hover:border-outline bg-surface-container-low/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="material-symbols-outlined text-primary text-[22px]">devices</span>
                        {theme === "system" && (
                          <span className="w-2 h-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-xs text-on-surface mb-0.5">System Default</p>
                        <p className="text-[11px] text-on-surface-variant">
                          Matches your OS appearance automatically.
                        </p>
                      </div>
                    </button>

                    {/* Dark Option */}
                    <button
                      type="button"
                      onClick={() => setTheme("dark")}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        theme === "dark"
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-outline-variant/70 hover:border-outline bg-surface-container-low/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="material-symbols-outlined text-primary text-[22px]">dark_mode</span>
                        {theme === "dark" && (
                          <span className="w-2 h-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-xs text-on-surface mb-0.5">Dark Palette</p>
                        <p className="text-[11px] text-on-surface-variant">
                          High contrast slate for low-light research.
                        </p>
                      </div>
                    </button>

                    {/* Light Option */}
                    <button
                      type="button"
                      onClick={() => setTheme("light")}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        theme === "light"
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-outline-variant/70 hover:border-outline bg-surface-container-low/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="material-symbols-outlined text-primary text-[22px]">light_mode</span>
                        {theme === "light" && (
                          <span className="w-2 h-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-xs text-on-surface mb-0.5">Light Palette</p>
                        <p className="text-[11px] text-on-surface-variant">
                          Crisp, clean surface with optimal daytime readability.
                        </p>
                      </div>
                    </button>
                  </div>
                </section>
              )}

              {activeTab === "accessibility" && (
                <section className="bg-surface-container-lowest border border-outline-variant/70 rounded-xl p-6 shadow-xs space-y-6">
                  <div className="border-b border-outline-variant/50 pb-4">
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="material-symbols-outlined text-primary text-[20px]">accessibility_new</span>
                      <h3 className="font-semibold text-base text-on-surface">Accessibility &amp; Controls</h3>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      Configure preferences for screen readers, motion, and topological diagrams.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs">
                    <div className="flex items-center justify-between p-4 rounded-xl bg-surface-container-low/50 border border-outline-variant/50">
                      <div>
                        <p className="font-semibold text-on-surface">Default to Accessible Graph Table</p>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          When inspecting analysis results, automatically expand the WCAG AA node data table alongside the visual graph.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleTableGraph}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                          defaultTableGraph ? "bg-primary" : "bg-outline-variant"
                        }`}
                      >
                        <span
                          className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${
                            defaultTableGraph ? "translate-x-5" : ""
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-xl bg-surface-container-low/50 border border-outline-variant/50">
                      <div>
                        <p className="font-semibold text-on-surface">Reduced Motion Mode</p>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          Minimize animations, pulse indicators, and diagram transitions throughout the workspace.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleReducedMotion}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                          reducedMotion ? "bg-primary" : "bg-outline-variant"
                        }`}
                      >
                        <span
                          className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${
                            reducedMotion ? "translate-x-5" : ""
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
