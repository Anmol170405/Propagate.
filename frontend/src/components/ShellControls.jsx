import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTheme } from "../context/ThemeContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { getHistory } from "../api/client.js";

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();
  return (
    <button
      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-outline-variant/60 hover:border-outline/80 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container transition-all cursor-pointer"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      type="button"
      onClick={toggleTheme}
    >
      <span className="material-symbols-outlined text-[18px]">
        {isDark ? "light_mode" : "dark_mode"}
      </span>
    </button>
  );
}

export function NotificationsControl() {
  const [open, setOpen] = useState(false);
  const [recentItems, setRecentItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function onClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    getHistory(4, 0)
      .then((data) => {
        if (!cancelled) setRecentItems(data.items || []);
      })
      .catch(() => {
        if (!cancelled) setRecentItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        className={`w-8 h-8 rounded-lg border transition-all flex items-center justify-center cursor-pointer ${
          open
            ? "border-primary bg-primary/10 text-primary"
            : "border-outline-variant/60 hover:border-outline/80 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container"
        }`}
        title="Recent Activity & Notifications"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="material-symbols-outlined text-[18px]">notifications</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-surface-container-lowest border border-outline-variant/70 rounded-xl shadow-lg z-50 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-outline-variant/50 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-primary">feed</span>
              <span className="font-semibold text-xs text-on-surface">Activity &amp; Updates</span>
            </div>
            <Link
              to="/search"
              onClick={() => setOpen(false)}
              className="text-[11px] text-primary hover:underline font-medium"
            >
              View history
            </Link>
          </div>

          {loading ? (
            <div className="py-6 text-center text-xs text-on-surface-variant">
              <span className="material-symbols-outlined animate-spin text-[18px] text-primary mb-1">
                sync
              </span>
              <p>Checking recent activity...</p>
            </div>
          ) : recentItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-on-surface-variant space-y-1">
              <span className="material-symbols-outlined text-[24px] text-outline opacity-60">
                notifications_none
              </span>
              <p className="font-medium text-on-surface">No recent activity</p>
              <p className="text-[11px] text-on-surface-variant/80">
                Analyses you run will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentItems.map((item) => {
                const isFake = String(item.verdict).toLowerCase() === "fake";
                const isReal = String(item.verdict).toLowerCase() === "real";
                return (
                  <button
                    key={item.analysis_reference_id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(`/workspace?id=${item.analysis_reference_id}`);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-surface-container-low/70 hover:bg-surface-container transition-colors border border-outline-variant/50 flex items-start gap-2.5 group cursor-pointer"
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        isFake ? "bg-rose-500" : isReal ? "bg-emerald-500" : "bg-primary"
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-on-surface truncate group-hover:text-primary transition-colors">
                        {item.title || "Untitled Analysis"}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-on-surface-variant">
                        <span className="font-code-sm uppercase font-semibold">
                          {item.verdict || item.processing_status}
                        </span>
                        <span>&bull;</span>
                        <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[14px] text-on-surface-variant group-hover:text-primary transition-colors mt-0.5">
                      chevron_right
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px] text-on-surface-variant">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              GNN Pipeline Active
            </span>
            <span className="font-code-sm text-[10px]">DualLayer v1</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function MoreControl() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const { logout } = useAuth();

  useEffect(() => {
    function onClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function handleLogout() {
    setOpen(false);
    await logout();
    sessionStorage.setItem("propagate:justLoggedOut", "1");
    navigate("/login");
  }

  return (
    <div className="relative" ref={ref}>
      <button
        className={`w-8 h-8 rounded-lg border transition-all flex items-center justify-center cursor-pointer ${
          open
            ? "border-primary bg-primary/10 text-primary"
            : "border-outline-variant/60 hover:border-outline/80 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container"
        }`}
        title="More Options"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="material-symbols-outlined text-[18px]">more_vert</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-52 bg-surface-container-lowest border border-outline-variant/70 rounded-xl shadow-lg z-50 py-1.5 text-xs">
          <button
            className="w-full text-left px-3.5 py-2 text-on-surface hover:bg-surface-container-low transition-colors flex items-center gap-2.5 cursor-pointer font-medium"
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/workspace");
            }}
          >
            <span className="material-symbols-outlined text-[17px] text-on-surface-variant">
              hub
            </span>
            Workspace
          </button>
          <button
            className="w-full text-left px-3.5 py-2 text-on-surface hover:bg-surface-container-low transition-colors flex items-center gap-2.5 cursor-pointer font-medium"
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/search");
            }}
          >
            <span className="material-symbols-outlined text-[17px] text-on-surface-variant">
              history
            </span>
            History &amp; Search
          </button>
          <button
            className="w-full text-left px-3.5 py-2 text-on-surface hover:bg-surface-container-low transition-colors flex items-center gap-2.5 cursor-pointer font-medium"
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/search?tab=library");
            }}
          >
            <span className="material-symbols-outlined text-[17px] text-on-surface-variant">
              bookmark_border
            </span>
            Verified Library
          </button>
          <button
            className="w-full text-left px-3.5 py-2 text-on-surface hover:bg-surface-container-low transition-colors flex items-center gap-2.5 cursor-pointer font-medium"
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/settings");
            }}
          >
            <span className="material-symbols-outlined text-[17px] text-on-surface-variant">
              tune
            </span>
            Settings
          </button>
          <div className="border-t border-outline-variant/50 my-1" />
          <button
            className="w-full text-left px-3.5 py-2 text-rose-500 hover:bg-rose-500/10 transition-colors flex items-center gap-2.5 cursor-pointer font-medium"
            type="button"
            onClick={handleLogout}
          >
            <span className="material-symbols-outlined text-[17px]">logout</span>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
