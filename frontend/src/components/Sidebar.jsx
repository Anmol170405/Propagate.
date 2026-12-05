import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Sidebar({ onNewAnalysis, mobileOpen = false, onCloseMobile }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const currentPath = location.pathname;
  const isLibrary = currentPath === "/search" && searchParams.get("tab") === "library";
  const isHistory = currentPath === "/search" && !isLibrary;

  const initials = user?.display_name
    ? user.display_name
        .split(" ")
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  function handleNewAnalysisClick() {
    if (onCloseMobile) onCloseMobile();
    if (onNewAnalysis) {
      onNewAnalysis();
    }
    if (currentPath !== "/workspace" || searchParams.get("id")) {
      navigate("/workspace");
    }
  }

  function handleNavClick() {
    if (onCloseMobile) onCloseMobile();
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 md:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`w-64 bg-surface border-r border-outline-variant/60 flex flex-col h-screen fixed left-0 top-0 z-50 md:z-40 select-none transition-transform duration-200 ease-in-out ${
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-outline-variant/50">
          <Link to="/workspace" onClick={handleNavClick} className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-on-primary transition-colors">
              <span className="material-symbols-outlined text-[19px]">account_tree</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm tracking-tight text-on-surface">Propagate</span>
                <span className="text-[10px] font-code-sm uppercase px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-medium tracking-wide">
                  GNN
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">Research Cascade Platform</p>
            </div>
          </Link>

          {/* Close button on mobile */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <span className="material-symbols-outlined text-[19px]">close</span>
          </button>
        </div>

      {/* Primary Action Button */}
      <div className="p-3">
        <button
          type="button"
          onClick={handleNewAnalysisClick}
          className="w-full bg-primary hover:bg-primary/90 text-on-primary text-xs font-medium py-2.5 px-3 rounded-lg transition-all flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] cursor-pointer"
        >
          <span className="material-symbols-outlined text-[17px]">add_circle</span>
          <span>New Analysis</span>
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto">
        <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/70">
          Navigation
        </p>

        <Link
          to="/workspace"
          onClick={handleNavClick}
          className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
            currentPath === "/workspace"
              ? "bg-primary/10 text-primary font-semibold"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              currentPath === "/workspace" ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            hub
          </span>
          <span className="flex-1 truncate">Workspace</span>
        </Link>

        <Link
          to="/search"
          onClick={handleNavClick}
          className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
            isHistory
              ? "bg-primary/10 text-primary font-semibold"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              isHistory ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            history
          </span>
          <span className="flex-1 truncate">History</span>
        </Link>

        <Link
          to="/search?tab=library"
          onClick={handleNavClick}
          className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
            isLibrary
              ? "bg-primary/10 text-primary font-semibold"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              isLibrary ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            bookmark_border
          </span>
          <span className="flex-1 truncate">Verified Library</span>
        </Link>

        <Link
          to="/settings"
          onClick={handleNavClick}
          className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
            currentPath === "/settings"
              ? "bg-primary/10 text-primary font-semibold"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              currentPath === "/settings" ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            tune
          </span>
          <span className="flex-1 truncate">Settings</span>
        </Link>

        <div className="pt-4">
          <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/70">
            Engine State
          </p>
          <div className="mx-1 p-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-on-surface font-semibold flex items-center gap-1.5 text-[11px]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                UPFD DualLayer
              </span>
              <span className="font-code-sm text-[10px] text-primary font-bold">88.4% Acc</span>
            </div>
            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              Relational GNN with PolitiFact &amp; GossipCop benchmark calibration.
            </p>
          </div>
        </div>
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-outline-variant/50 bg-surface">
        <div className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-surface-container-low transition-colors">
          <div className="w-8 h-8 rounded-full bg-surface-container-high text-on-surface font-semibold text-xs flex items-center justify-center shrink-0 border border-outline-variant/60">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-on-surface truncate leading-snug">
                {user?.display_name || "Guest Researcher"}
              </p>
              {user?.email === "guest@propagate.ai" && (
                <span className="text-[9px] font-code-sm uppercase px-1 py-0.2 rounded bg-surface-container-high text-on-surface-variant font-semibold">
                  Guest
                </span>
              )}
            </div>
            <p className="text-[11px] text-on-surface-variant truncate leading-none mt-0.5">
              {user?.email === "guest@propagate.ai" ? "Anonymous Session" : user?.email || "researcher@propagate.ai"}
            </p>
          </div>
          {user?.email === "guest@propagate.ai" ? (
            <Link
              to="/login"
              onClick={handleNavClick}
              title="Sign in with credentials"
              className="text-[11px] font-medium text-on-surface hover:underline px-1.5 py-1 rounded bg-surface-container-low border border-outline-variant/60 shrink-0"
            >
              Sign in
            </Link>
          ) : (
            <button
              type="button"
              title="Sign out"
              onClick={async () => {
                if (onCloseMobile) onCloseMobile();
                await logout();
                sessionStorage.setItem("propagate:justLoggedOut", "1");
                navigate("/login");
              }}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">logout</span>
            </button>
          )}
        </div>
      </div>
    </aside>
    </>
  );
}
