import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getHistory, search, cancelAnalysis, ApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../lib/toast.jsx";
import Sidebar from "../components/Sidebar.jsx";
import { ThemeToggle, NotificationsControl, MoreControl } from "../components/ShellControls.jsx";

const PAGE_SIZE = 20;

export default function SearchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const showToast = useToast();

  const isLibraryTab = searchParams.get("tab") === "library";

  const [queryInput, setQueryInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(null);
  const [subtitle, setSubtitle] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [verdictFilter, setVerdictFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        if (activeQuery) {
          const data = await search(activeQuery);
          if (cancelled) return;
          setItems(data.items);
          setTotal(null);
          setSubtitle(`Showing search results for "${activeQuery}" (${data.items.length} cases)`);
          setLoadError(false);
        } else {
          const data = await getHistory(PAGE_SIZE, offset);
          if (cancelled) return;
          setItems(data.items);
          setTotal(data.total);
          setSubtitle(
            data.total === 0
              ? "No analyses recorded yet."
              : `Showing ${offset + 1}–${offset + data.items.length} of ${data.total} recorded cases`
          );
          setLoadError(false);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof ApiError ? err.message : "Could not reach the server.";
        setSubtitle(msg);
        setItems([]);
        setLoadError(true);
        showToast(msg, "error");
      }
    }
    refresh();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuery, offset, refreshKey]);

  const shownTo = offset + items.length;
  const prevDisabled = activeQuery ? true : offset === 0;
  const nextDisabled = activeQuery ? true : total === null || shownTo >= total;

  const displayedItems = items.filter((item) => {
    // If Library tab is active, show completed cases (especially high/moderate confidence)
    if (isLibraryTab) {
      if (item.processing_status !== "complete") return false;
    }
    if (verdictFilter !== "all") {
      if (!item.verdict || item.verdict.toLowerCase() !== verdictFilter) return false;
    }
    if (dateFilter !== "all" && item.created_at) {
      const itemTime = new Date(item.created_at).getTime();
      const diffMs = Date.now() - itemTime;
      if (dateFilter === "24h" && diffMs > 24 * 3600 * 1000) return false;
      if (dateFilter === "7d" && diffMs > 7 * 86400 * 1000) return false;
      if (dateFilter === "30d" && diffMs > 30 * 86400 * 1000) return false;
    }
    return true;
  });

  function handleSearchKeyDown(e) {
    if (e.key !== "Enter") return;
    setActiveQuery(queryInput.trim());
    setOffset(0);
  }

  function handleTabChange(tab) {
    if (tab === "library") {
      setSearchParams({ tab: "library" });
    } else {
      setSearchParams({});
    }
    setOffset(0);
  }

  return (
    <div className="bg-background text-on-background font-body-md h-screen flex overflow-hidden">
      <Sidebar
        onNewAnalysis={() => navigate("/workspace")}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 ml-0 md:ml-64 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="bg-surface/80 backdrop-blur-md sticky top-0 z-30 border-b border-outline-variant/60 flex justify-between items-center h-16 px-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden w-8 h-8 rounded-lg border border-outline-variant/60 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <span className="material-symbols-outlined text-[19px]">menu</span>
            </button>
            <span className="font-semibold text-sm text-on-surface truncate">
              {isLibraryTab ? "Verified Library" : "Research History & Search"}
            </span>
            <span className="h-4 w-[1px] bg-outline-variant/60 hidden sm:block"></span>
            <span className="text-[11px] font-code-sm text-on-surface-variant hidden sm:block">
              {total !== null ? `${total} cases indexed` : "Search active"}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden md:block w-72">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[17px]">
                search
              </span>
              <input
                className="w-full bg-surface-container-low/60 border border-outline-variant/70 rounded-lg py-1.5 pl-9 pr-8 text-xs text-on-surface placeholder-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors font-sans"
                placeholder="Search case ID, claim, or title..."
                type="text"
                aria-label="Search analyses"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={handleSearchKeyDown}
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput("");
                    setActiveQuery("");
                    setOffset(0);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 sm:border-l sm:border-outline-variant/50 sm:pl-3">
              <ThemeToggle />
              <NotificationsControl />
              <MoreControl />
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-surface-container-low/50">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">
            {/* Mobile Search Bar */}
            <div className="block md:hidden relative w-full">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[17px]">
                search
              </span>
              <input
                className="w-full bg-surface-container-lowest border border-outline-variant/70 rounded-lg py-2 pl-9 pr-8 text-xs text-on-surface placeholder-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors font-sans"
                placeholder="Search case ID, claim, or title..."
                type="text"
                aria-label="Search analyses mobile"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={handleSearchKeyDown}
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput("");
                    setActiveQuery("");
                    setOffset(0);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                </button>
              )}
            </div>
            {/* Tab navigation & Filters */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-outline-variant/50 pb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTabChange("history")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    !isLibraryTab
                      ? "bg-primary text-on-primary font-semibold shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">history</span>
                  <span>All Analyses</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTabChange("library")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isLibraryTab
                      ? "bg-primary text-on-primary font-semibold shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">bookmark</span>
                  <span>Verified Library</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                    Verdict:
                  </span>
                  <select
                    className="bg-surface-container-lowest border border-outline-variant/70 rounded-lg px-2.5 py-1 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer font-medium"
                    value={verdictFilter}
                    onChange={(e) => setVerdictFilter(e.target.value)}
                  >
                    <option value="all">All Verdicts</option>
                    <option value="real">Real Only</option>
                    <option value="fake">Fake Only</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                    Timeframe:
                  </span>
                  <select
                    className="bg-surface-container-lowest border border-outline-variant/70 rounded-lg px-2.5 py-1 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer font-medium"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                  >
                    <option value="all">All Time</option>
                    <option value="24h">Past 24 Hours</option>
                    <option value="7d">Past 7 Days</option>
                    <option value="30d">Past 30 Days</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Cases Table */}
            <div className="bg-surface-container-lowest border border-outline-variant/70 rounded-xl overflow-x-auto shadow-xs">
              <table className="w-full min-w-[620px] text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/60 text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
                    <th className="py-3 px-4 w-5/12">Case Identifier &amp; Content</th>
                    <th className="py-3 px-4 w-2/12">GNN Verdict</th>
                    <th className="py-3 px-4 w-2/12">Confidence</th>
                    <th className="py-3 px-4 w-2/12">Analyzed</th>
                    <th className="py-3 px-4 w-1/12 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-xs divide-y divide-outline-variant/40">
                  {displayedItems.length === 0 && !loadError && (
                    <tr>
                      <td colSpan={5} className="py-12 px-4 text-center text-on-surface-variant">
                        <div className="max-w-xs mx-auto space-y-2">
                          <span className="material-symbols-outlined text-3xl text-outline opacity-60">
                            manage_search
                          </span>
                          <p className="font-semibold text-on-surface text-sm">No matching cases</p>
                          <p className="text-xs text-on-surface-variant leading-relaxed">
                            {activeQuery
                              ? `No analyses matched "${activeQuery}".`
                              : isLibraryTab
                                ? "No completed library cases matching current filters."
                                : "Run your first cascade analysis in the workspace."}
                          </p>
                          <button
                            type="button"
                            onClick={() => navigate("/workspace")}
                            className="mt-2 text-xs text-primary font-medium hover:underline inline-flex items-center gap-1"
                          >
                            <span>Go to Workspace</span>
                            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {displayedItems.map((item) => (
                    <ResultRow
                      key={item.analysis_reference_id}
                      item={item}
                      showToast={showToast}
                      onDeleted={() => setRefreshKey((k) => k + 1)}
                    />
                  ))}
                </tbody>
              </table>

              {/* Table Footer */}
              <div className="px-4 py-3 border-t border-outline-variant/50 bg-surface-container-low/30 flex items-center justify-between text-xs text-on-surface-variant">
                <span>{subtitle || "\u00a0"}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    disabled={prevDisabled}
                    onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                    title="Previous page"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                  </button>
                  <span className="text-[11px] font-code-sm px-1.5">
                    Page {Math.floor(offset / PAGE_SIZE) + 1}
                  </span>
                  <button
                    className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    disabled={nextDisabled}
                    onClick={() => setOffset((o) => o + PAGE_SIZE)}
                    title="Next page"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function ResultRow({ item, showToast, onDeleted }) {
  const navigate = useNavigate();
  const idShort = item.analysis_reference_id.slice(0, 8);
  const date = new Date(item.created_at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const isComplete = item.processing_status === "complete";
  const isFake = isComplete && String(item.verdict).toLowerCase() === "fake";
  const isReal = isComplete && String(item.verdict).toLowerCase() === "real";

  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e) {
    e.stopPropagation();
    const inFlight = item.processing_status === "pending" || item.processing_status === "processing";
    const confirmed = window.confirm(
      inFlight
        ? "Cancel this analysis in progress?"
        : "Delete this analysis from history? This cannot be undone."
    );
    if (!confirmed || deleting) return;
    setDeleting(true);
    try {
      await cancelAnalysis(item.analysis_reference_id);
      showToast(inFlight ? "Analysis cancelled." : "Analysis deleted.", "success");
      onDeleted();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not reach the server.", "error");
      setDeleting(false);
    }
  }

  return (
    <tr
      className="hover:bg-surface-container-low/60 transition-colors group cursor-pointer"
      onClick={() => {
        navigate(`/workspace?id=${item.analysis_reference_id}`);
      }}
    >
      <td className="py-3 px-4">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="font-code-sm text-[11px] text-primary font-semibold tracking-wider">
            #{idShort}
          </span>
          <span className="text-[10px] text-on-surface-variant/70 font-code-sm">
            UPFD
          </span>
        </div>
        <p className="font-medium text-xs text-on-surface truncate max-w-md group-hover:text-primary transition-colors">
          {item.title ? item.title : "Untitled Document or Passage"}
        </p>
      </td>

      <td className="py-3 px-4">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold tracking-wide font-code-sm uppercase ${
            isFake
              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
              : isReal
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                : "bg-surface-container text-on-surface-variant border-outline-variant/60"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isFake ? "bg-rose-500" : isReal ? "bg-emerald-500" : "bg-outline"
            }`}
          />
          {isComplete ? item.verdict : item.processing_status}
        </span>
      </td>

      <td className="py-3 px-4">
        {isComplete ? (
          <span className="font-code-sm text-xs text-on-surface capitalize font-medium">
            {item.confidence_band || "Standard"}
          </span>
        ) : (
          <span className="text-on-surface-variant text-xs">-</span>
        )}
      </td>

      <td className="py-3 px-4 text-on-surface-variant font-code-sm text-xs">
        {date}
      </td>

      <td className="py-3 px-4 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          <button
            className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50 cursor-pointer"
            type="button"
            title={
              item.processing_status === "pending" || item.processing_status === "processing"
                ? "Cancel analysis"
                : "Delete from history"
            }
            aria-label="Delete analysis"
            disabled={deleting}
            onClick={handleDelete}
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
          <span className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant group-hover:text-primary transition-colors">
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </span>
        </div>
      </td>
    </tr>
  );
}
