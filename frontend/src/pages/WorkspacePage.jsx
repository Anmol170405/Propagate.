import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  submitText,
  submitUrl,
  submitFile,
  getResult,
  cancelAnalysis,
  retryExplanation,
  pollStatus,
  ApiError,
} from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../lib/toast.jsx";
import Sidebar from "../components/Sidebar.jsx";
import { ThemeToggle, NotificationsControl, MoreControl } from "../components/ShellControls.jsx";

const STAGE_ORDER = ["preparing_features", "building_graph", "running_model", "finalizing", "generating_explanation"];
const STAGE_TEXT = {
  preparing_features: "Preparing features",
  building_graph: "Building graph",
  running_model: "Running model",
  finalizing: "Finalizing",
  generating_explanation: "Generating explanation",
};
// Real processing_status values the backend ever writes are exactly
// "pending" | "processing" | "complete" | "failed" -- there is no
// distinct "cancelled" status server-side (service.py's cancel_analysis
// sets processing_status="failed" plus extra_metadata.cancelled=True,
// and that metadata flag is not exposed by AnalysisStatusResponse). So
// the ONLY moment this UI can honestly know a cancellation happened is
// the synchronous 200 response from DELETE /analyses/{id} itself -- not
// anything observed later via polling. See handleCancel below.
const TYPE_MAP = {
  text_fields: { type: "text", title: "Raw Text" },
  link: { type: "url", title: "Web URL" },
  picture_as_pdf: { type: "file", title: "Document (PDF)" },
  description: { type: "file", title: "Data File (TXT)" },
};

export default function WorkspacePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const deepLinkId = searchParams.get("id");

  // "grid" | "active" | "processing" | "failed" | "cancelled" | "result"
  const [view, setView] = useState(deepLinkId ? "loading-deep-link" : "grid");
  const [selectedType, setSelectedType] = useState(null); // {type, title, icon}
  const [textValue, setTextValue] = useState("");
  const [urlValue, setUrlValue] = useState("");
  const [file, setFile] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState(null);
  const [failedReason, setFailedReason] = useState("");
  const [result, setResult] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const referenceIdRef = useRef(null);
  const pollControllerRef = useRef(null);
  const viewingExistingRef = useRef(Boolean(deepLinkId));

  function stopPolling() {
    if (pollControllerRef.current) {
      pollControllerRef.current.abort();
      pollControllerRef.current = null;
    }
  }

  // Deep link: /workspace?id=<uuid> shows a past, already-complete
  // analysis read-only, reusing the exact same result renderer as a
  // freshly-finished one. No separate detail page/route for this.
  useEffect(() => {
    if (!deepLinkId) {
      stopPolling();
      referenceIdRef.current = null;
      setSelectedType(null);
      setTextValue("");
      setUrlValue("");
      setFile(null);
      setSubmitError("");
      setCancelError("");
      setResult(null);
      setView("grid");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const r = await getResult(deepLinkId);
        if (cancelled) return;
        referenceIdRef.current = deepLinkId;
        // ROOT-CAUSE FIX: previously this unconditionally rendered
        // ResultView regardless of r.processing_status -- a
        // pending/processing/failed analysis has verdict="",
        // raw_score=None, etc. as its genuine current state, which
        // ResultView then showed as if it were a real completed
        // result (blank verdict, "n/a" raw score, "Unavailable"
        // signals). processing_status is a real field on the
        // response now; branch on it honestly instead.
        if (r.processing_status === "complete") {
          setResult(r);
          setView("result");
        } else if (r.processing_status === "failed") {
          setFailedReason(r.failure_reason || "This analysis did not complete successfully.");
          setView("failed");
        } else {
          // pending/processing: resume live polling instead of
          // showing a stale, blank-looking snapshot.
          beginProcessing();
        }
      } catch (err) {
        if (cancelled) return;
        setSubmitError(err instanceof ApiError ? err.message : "Could not load that analysis.");
        setView("grid");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkId]);

  // Stop polling if the user navigates away mid-analysis.
  useEffect(() => {
    window.addEventListener("pagehide", stopPolling);
    return () => {
      window.removeEventListener("pagehide", stopPolling);
      stopPolling();
    };
  }, []);

  function resetToGrid() {
    stopPolling();
    referenceIdRef.current = null;
    setSelectedType(null);
    setTextValue("");
    setUrlValue("");
    setFile(null);
    setSubmitError("");
    setCancelError("");
    setResult(null);
    setView("grid");
    if (deepLinkId) {
      navigate("/workspace", { replace: true });
    }
  }

  function pickType(icon) {
    setSelectedType({ ...TYPE_MAP[icon], icon });
    setSubmitError("");
    setView("active");
  }

  async function handleSubmit() {
    setSubmitError("");
    setSubmitting(true);
    try {
      let response;
      if (selectedType?.type === "text") {
        const text = textValue.trim();
        if (!text) throw new Error("Paste some text first.");
        response = await submitText(text);
      } else if (selectedType?.type === "url") {
        const url = urlValue.trim();
        if (!url) throw new Error("Enter a URL first.");
        response = await submitUrl(url);
      } else if (selectedType?.type === "file") {
        if (!file) throw new Error("Choose a file first.");
        response = await submitFile(file);
      } else {
        throw new Error("Choose an input type first.");
      }

      referenceIdRef.current = response.analysis_reference_id;
      showToast("Analysis submitted.", "success");
      beginProcessing();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.status === 429
            ? `${err.message}${err.retryAfterSeconds ? ` Try again in ${err.retryAfterSeconds}s.` : ""}`
            : err.message
          : err.message || "Could not submit the analysis.";
      setSubmitError(message);
      showToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  function beginProcessing() {
    setStage(null);
    setCancelError("");
    setView("processing");

    const controller = new AbortController();
    pollControllerRef.current = controller;
    const referenceId = referenceIdRef.current;

    pollStatus(referenceId, {
      intervalMs: 2000,
      signal: controller.signal,
      onUpdate: (status) => setStage(status.stage),
    })
      .then(async (finalStatus) => {
        if (controller.signal.aborted) return; // cancelled locally or navigated away
        if (finalStatus.status === "complete") {
          const r = await getResult(referenceId);
          setResult(r);
          showToast("Analysis complete.", "success");
          setView("result");
        } else if (finalStatus.status === "failed") {
          // Real terminal statuses are only "complete" | "failed" -- a
          // successful user-initiated cancellation is handled entirely
          // in handleCancel below (the only place this UI can honestly
          // confirm one happened), never inferred here.
          // The real persisted reason lives on the result contract
          // (failure_reason) -- fetch it once rather than showing a
          // generic message when a specific one exists.
          let reason = null;
          try {
            reason = (await getResult(referenceId)).failure_reason;
          } catch {
            // fall through to the generic message
          }
          setFailedReason(
            reason ||
              `The pipeline reported a failure${finalStatus.stage ? ` during "${STAGE_TEXT[finalStatus.stage] ?? finalStatus.stage}"` : ""}.`,
          );
          showToast("Analysis failed.", "error");
          setView("failed");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailedReason("Lost contact with the server while checking status.");
          showToast("Lost contact with the server.", "error");
          setView("failed");
        }
      });
  }

  async function handleCancel() {
    const referenceId = referenceIdRef.current;
    if (!referenceId || cancelling) return;
    setCancelling(true);
    setCancelError("");
    try {
      // Only stop polling and show the cancelled state once the backend
      // has actually confirmed the cancellation (a 200 response). If it
      // rejects the request (409 AnalysisNotCancellable -- e.g. the
      // analysis already completed or failed on its own first, or 404),
      // polling is left running so the UI settles on whatever the real
      // terminal state turns out to be, and the user sees a real error
      // instead of a false "cancelled" confirmation.
      await cancelAnalysis(referenceId);
      stopPolling();
      showToast("Analysis cancelled.", "info");
      setView("cancelled");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Could not reach the server to cancel this analysis.";
      setCancelError(message);
      showToast(message, "error");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="bg-background text-on-background h-screen flex overflow-hidden font-body-md text-body-md">
      <Sidebar
        onNewAnalysis={resetToGrid}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <main className="flex-1 ml-0 md:ml-64 flex flex-col h-screen overflow-hidden">
        <header className="flex justify-between items-center px-4 sm:px-6 w-full sticky top-0 z-30 bg-surface/80 backdrop-blur-md border-b border-outline-variant/60 h-16 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden w-8 h-8 rounded-lg border border-outline-variant/60 text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <span className="material-symbols-outlined text-[19px]">menu</span>
            </button>
            <span className="font-semibold text-sm text-on-surface">Research Workspace</span>
            <span className="h-4 w-[1px] bg-outline-variant/60 hidden sm:block"></span>
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium font-code-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>DualLayer GNN v2.0 Ready</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <NotificationsControl />
            <MoreControl />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-surface-container-low p-margin-page relative">
          <div className="max-w-4xl mx-auto space-y-8 pb-20">
            {view === "grid" && (
              <>
                <div className="text-center max-w-xl mx-auto pt-10 pb-6">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 text-primary font-code-sm text-xs font-medium mb-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
                    <span>UPFD Benchmark &bull; RGCN Cascades</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface mb-2">
                    Misinformation Cascade Analysis
                  </h2>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    Map propagation dynamics, evaluate diffusion cascades against UPFD benchmarks (PolitiFact and GossipCop), and generate grounded verification signals.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-0 pb-2">
                  <span className="text-[11px] font-medium text-on-surface-variant">Benchmark Demos:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedType({ ...TYPE_MAP["text_fields"], icon: "text_fields" });
                      setTextValue(
                        "BREAKING EXCLUSIVE: Secret underground laboratory whistleblower exposes hidden miracle cure suppressed by global medical cartel! Banned worldwide, this shocking breakthrough reverses cellular aging within 72 hours. Medical elites are terrified and censoring the truth! Share before it is taken down!!!"
                      );
                      setView("active");
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    <span>Viral Misinformation Claim</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedType({ ...TYPE_MAP["text_fields"], icon: "text_fields" });
                      setTextValue(
                        "According to a peer-reviewed clinical trial published by researchers at Johns Hopkins University School of Medicine, longitudinal analysis confirmed a 14% improvement in cardiovascular outcomes among participants adhering to standardized Mediterranean dietary protocols over a five-year observational cohort study, according to official department findings."
                      );
                      setView("active");
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Attributed Academic Study</span>
                  </button>
                </div>
                {submitError && (
                  <div className="max-w-md mx-auto p-3 rounded-lg bg-error-container/40 border border-error/30 text-error text-xs flex items-center gap-2" role="alert">
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    <span>{submitError}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <InputCard
                    icon="format_quote"
                    title="Raw Text"
                    badge="Direct Input"
                    description="Paste unstructured text for immediate entity extraction, topological features, and sentiment mapping."
                    onClick={() => pickType("text_fields")}
                  />
                  <InputCard
                    icon="link"
                    title="Web URL"
                    badge="Web Article"
                    description="Target a public article for automated scraping, content canonicalization, and cascade analysis."
                    onClick={() => pickType("link")}
                  />
                  <InputCard
                    icon="picture_as_pdf"
                    title="Document (PDF)"
                    badge="PDF &bull; 10MB"
                    description="Upload research reports, statements, or publications for deep structural text and cascade parsing."
                    onClick={() => pickType("picture_as_pdf")}
                  />
                  <InputCard
                    icon="description"
                    title="Data File (TXT)"
                    badge="Plain Text"
                    description="Ingest plain text articles, social transcripts, or data dumps for sequential pattern evaluation."
                    onClick={() => pickType("description")}
                  />
                </div>
              </>
            )}

            {view === "active" && selectedType && (
              <div className="mt-4 bg-surface-container-lowest border border-outline-variant/60 rounded-xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-5 border-b border-outline-variant/50 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                      <span className="material-symbols-outlined text-[19px]">{selectedType.icon}</span>
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-on-surface">
                        {selectedType.type === "url" ? "Target Article URL" : selectedType.title}
                      </h3>
                      <p className="text-[11px] text-on-surface-variant">
                        {selectedType.type === "text"
                          ? "Enter text passage for entity extraction & GNN propagation"
                          : selectedType.type === "url"
                            ? "Article will be safely extracted and checked against SSRF filters"
                            : "PDF or TXT document (max 10MB) for cascade modeling"}
                      </p>
                    </div>
                  </div>
                  <button
                    className="text-on-surface-variant hover:text-on-surface text-xs font-medium flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-surface-container transition-colors"
                    type="button"
                    onClick={resetToGrid}
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                    <span>Back</span>
                  </button>
                </div>
                {submitError && (
                  <div className="mb-4 p-3 rounded-lg bg-error-container/40 border border-error/30 text-error text-xs flex items-center gap-2" role="alert">
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    <span>{submitError}</span>
                  </div>
                )}
                <div className="space-y-4">
                  {selectedType.type === "text" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-on-surface-variant">Content Passage</span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setTextValue(
                                "BREAKING EXCLUSIVE: Secret underground laboratory whistleblower exposes hidden miracle cure suppressed by global medical cartel! Banned worldwide, this shocking breakthrough reverses cellular aging within 72 hours. Medical elites are terrified and censoring the truth! Share before it is taken down!!!"
                              )
                            }
                            className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Load Misinformation Sample
                          </button>
                          <span className="text-outline-variant">|</span>
                          <button
                            type="button"
                            onClick={() =>
                              setTextValue(
                                "According to a peer-reviewed clinical trial published by researchers at Johns Hopkins University School of Medicine, longitudinal analysis confirmed a 14% improvement in cardiovascular outcomes among participants adhering to standardized Mediterranean dietary protocols over a five-year observational cohort study, according to official department findings."
                              )
                            }
                            className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Load Verified Sample
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="w-full bg-surface-container-low/50 border border-outline-variant/70 focus:border-primary focus:ring-1 focus:ring-primary rounded-xl font-code-sm text-xs p-3.5 text-on-surface placeholder-outline transition-colors resize-y min-h-[180px] focus:outline-none"
                        placeholder="Paste article, claim, or report text to evaluate..."
                        aria-label="Article or passage text"
                        value={textValue}
                        onChange={(e) => setTextValue(e.target.value)}
                      />
                      <div className="flex justify-between items-center px-1 text-[11px] text-on-surface-variant">
                        <span>Characters: {textValue.length}</span>
                        <span>Words: {textValue.trim() ? textValue.trim().split(/\s+/).length : 0}</span>
                      </div>
                    </div>
                  )}
                  {selectedType.type === "url" && (
                    <div className="space-y-2">
                      <div className="flex items-center rounded-xl border border-outline-variant/70 bg-surface-container-low/50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary overflow-hidden transition-colors">
                        <span className="px-3.5 text-xs text-on-surface-variant font-code-sm border-r border-outline-variant/50 select-none">
                          URL
                        </span>
                        <input
                          className="w-full bg-transparent p-3 font-code-sm text-xs text-on-surface placeholder-outline focus:outline-none"
                          placeholder="https://example.com/article"
                          type="url"
                          aria-label="Article URL"
                          value={urlValue}
                          onChange={(e) => setUrlValue(e.target.value)}
                        />
                      </div>
                      <p className="text-[11px] text-on-surface-variant px-1">
                        Must begin with http:// or https:// and resolve to a public domain.
                      </p>
                    </div>
                  )}
                  {selectedType.type === "file" && (
                    <div className="space-y-3">
                      <label
                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                          file
                            ? "border-primary/60 bg-primary/5"
                            : "border-outline-variant/60 hover:border-primary/60 hover:bg-surface-container-low/50"
                        }`}
                      >
                        <input
                          className="hidden"
                          type="file"
                          accept={selectedType.icon === "picture_as_pdf" ? ".pdf" : ".txt"}
                          aria-label="Document or data file to upload"
                          onChange={(e) => setFile(e.target.files[0] ?? null)}
                        />
                        <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                          <span className="material-symbols-outlined text-2xl">
                            {file ? "check_circle" : "cloud_upload"}
                          </span>
                        </div>
                        {file ? (
                          <div>
                            <p className="font-semibold text-sm text-on-surface mb-0.5">{file.name}</p>
                            <p className="font-code-sm text-xs text-primary font-medium">
                              {(file.size / 1024).toFixed(1)} KB &bull; Selected for parsing
                            </p>
                            <span className="inline-block mt-2 text-xs text-on-surface-variant underline">
                              Click to choose a different file
                            </span>
                          </div>
                        ) : (
                          <div>
                            <p className="font-medium text-sm text-on-surface mb-1">
                              Click to choose a file or drag and drop
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              {selectedType.icon === "picture_as_pdf" ? "PDF document" : "TXT text file"} (up to 10MB)
                            </p>
                          </div>
                        )}
                      </label>
                    </div>
                  )}
                  <div className="flex justify-end items-center gap-3 pt-3 border-t border-outline-variant/40 mt-5">
                    <button
                      type="button"
                      onClick={resetToGrid}
                      className="px-4 py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      className="bg-primary hover:bg-primary/90 text-on-primary px-5 py-2.5 rounded-lg text-xs font-medium transition-all flex items-center gap-2 disabled:opacity-50 shadow-sm active:scale-[0.99]"
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmit}
                    >
                      <span>{submitting ? "Submitting\u2026" : "Initialize Processing"}</span>
                      <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {view === "processing" && (
              <ProcessingView stage={stage} cancelling={cancelling} cancelError={cancelError} onCancel={handleCancel} />
            )}

            {view === "failed" && (
              <div className="mt-12 max-w-md mx-auto bg-error-container border border-error/30 p-6 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <span className="material-symbols-outlined text-error">error</span>
                  <h4 className="font-headline-sm text-headline-sm text-error">Analysis failed</h4>
                </div>
                <p className="font-body-md text-body-md text-on-error-container mb-4">{failedReason}</p>
                <button
                  className="bg-error text-on-error font-label-md px-4 py-2 rounded hover:opacity-90 transition-opacity"
                  type="button"
                  onClick={resetToGrid}
                >
                  Start a new analysis
                </button>
              </div>
            )}

            {view === "cancelled" && (
              <div className="mt-12 max-w-md mx-auto bg-surface-container-high border border-outline-variant border-dashed p-6 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <span className="material-symbols-outlined text-on-surface-variant">cancel</span>
                  <h4 className="font-headline-sm text-headline-sm text-on-surface-variant">Analysis cancelled</h4>
                </div>
                <button
                  className="bg-transparent border border-outline-variant text-on-surface font-label-md px-4 py-2 rounded hover:bg-surface-container transition-colors"
                  type="button"
                  onClick={resetToGrid}
                >
                  Start a new analysis
                </button>
              </div>
            )}

            {view === "result" && result && <ResultView result={result} showToast={showToast} onReset={resetToGrid} />}
          </div>
        </div>
      </main>
    </div>
  );
}

function InputCard({ icon, title, badge, description, onClick }) {
  return (
    <button
      className="flex flex-col items-start p-5 bg-surface-container-lowest border border-outline-variant/70 hover:border-primary/60 dark:border-outline-variant/40 dark:hover:border-primary/50 rounded-xl hover:shadow-md hover:-translate-y-0.5 transition-all text-left group w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      type="button"
      onClick={onClick}
    >
      <div className="flex items-center justify-between w-full mb-3.5">
        <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-on-primary transition-colors">
          <span className="material-symbols-outlined text-[20px]">{icon}</span>
        </div>
        {badge && (
          <span className="font-code-sm text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-surface-container-high/80 text-on-surface-variant font-medium">
            {badge}
          </span>
        )}
      </div>
      <h3 className="font-semibold text-sm text-on-surface mb-1 flex items-center gap-1.5 group-hover:text-primary transition-colors">
        <span>{title}</span>
        <span className="material-symbols-outlined text-[15px] opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all text-primary">
          arrow_forward
        </span>
      </h3>
      <p className="text-xs text-on-surface-variant leading-relaxed">{description}</p>
    </button>
  );
}

function ProcessingView({ stage, cancelling, cancelError, onCancel }) {
  const currentIndex = STAGE_ORDER.indexOf(stage);
  return (
    <div className="mt-8 max-w-md mx-auto bg-surface-container-lowest border border-outline-variant/60 rounded-xl p-8 shadow-xs">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-3xl animate-spin">memory</span>
        </div>
        <h3 className="font-semibold text-base text-on-surface mb-1">Evaluating Graph Cascade</h3>
        <p className="font-code-sm text-xs text-primary font-medium">
          {stage ? STAGE_TEXT[stage] ?? stage : "Initializing queue"}
        </p>
      </div>
      <ol className="space-y-2.5 mb-6 text-xs">
        {STAGE_ORDER.map((s, i) => {
          const isDone = currentIndex !== -1 && i < currentIndex;
          const isCurrent = i === currentIndex;
          return (
            <li
              key={s}
              className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${
                isCurrent
                  ? "bg-primary/10 text-primary font-semibold"
                  : isDone
                    ? "text-on-surface font-medium"
                    : "text-on-surface-variant/60"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isDone ? "check_circle" : isCurrent ? "sync" : "radio_button_unchecked"}
              </span>
              <span>{STAGE_TEXT[s]}</span>
            </li>
          );
        })}
      </ol>
      {cancelError && (
        <p className="text-center text-xs text-error mb-4" role="alert">
          {cancelError}
        </p>
      )}
      <div className="flex justify-center border-t border-outline-variant/40 pt-4">
        <button
          className="text-xs font-medium text-error hover:bg-error/10 px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
          type="button"
          disabled={cancelling}
          onClick={onCancel}
        >
          {cancelling ? "Cancelling\u2026" : "Cancel Analysis"}
        </button>
      </div>
    </div>
  );
}

const BAND_CONFIG = {
  high: {
    label: "High Confidence",
    badge: "bg-surface-container-high text-on-surface border border-outline-variant/80",
  },
  moderate: {
    label: "Moderate Confidence",
    badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30",
  },
  low: {
    label: "Low Confidence",
    badge: "bg-surface-container-low text-on-surface-variant border border-outline-variant/60",
  },
};

function ResultView({ result, showToast, onReset }) {
  const isFake = String(result.verdict).toLowerCase() === "fake";
  const isReal = String(result.verdict).toLowerCase() === "real";
  const confBand = BAND_CONFIG[result.confidence_band] ?? {
    label: `${result.confidence_band || "Standard"} Confidence`,
    badge: "bg-slate-500/10 text-on-surface-variant border border-outline-variant/60",
  };

  return (
    <div className="mt-4 max-w-4xl mx-auto space-y-6">
      {/* Primary Verdict & Model Confidence Card */}
      <div className="bg-surface-container-lowest border border-outline-variant/70 rounded-xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 border-b border-outline-variant/50 pb-5">
          <div>
            <div className="flex items-center gap-3">
              <span
                className={`text-xs font-bold uppercase tracking-wider px-3.5 py-1 rounded-lg border ${
                  isFake
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                    : isReal
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                      : "bg-slate-500/10 text-on-surface border-outline-variant/60"
                }`}
              >
                {result.verdict || "Unverified"}
              </span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-lg ${confBand.badge}`}>
                {confBand.label}
              </span>
            </div>
            <p className="font-code-sm text-xs text-on-surface-variant mt-2.5">
              Ref: <span className="text-on-surface select-all">{result.analysis_reference_id}</span> &middot; Model:{" "}
              <span className="text-on-surface font-semibold">{result.model_version}</span>
            </p>
          </div>
          <div className="text-left sm:text-right sm:border-l sm:border-outline-variant/60 sm:pl-6">
            <span className="text-[11px] font-medium text-on-surface-variant block uppercase tracking-wider mb-0.5">
              Raw Model Score
            </span>
            <span className="font-code-sm text-2xl font-bold text-on-surface">
              {result.raw_score === null ? "n/a" : result.raw_score.toFixed(4)}
            </span>
            <span className="font-code-sm text-[11px] text-on-surface-variant block mt-0.5">
              {result.is_calibrated_prob ? "Calibrated probability" : "Uncalibrated confidence"}
            </span>
          </div>
        </div>

        {/* Status Signals Grid */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
          <div className="bg-surface-container-low/70 p-3 rounded-lg border border-outline-variant/50">
            <dt className="text-on-surface-variant text-[11px] font-medium">Propagation Layer</dt>
            <dd className="font-code-sm font-semibold text-xs mt-1 flex items-center gap-1.5 text-primary">
              <span className="material-symbols-outlined text-[15px]">
                {result.propagation_available ? "check_circle" : "cancel"}
              </span>
              {result.propagation_available ? "Active (Direct Shares)" : "Unavailable"}
            </dd>
          </div>
          <div className="bg-surface-container-low/70 p-3 rounded-lg border border-outline-variant/50">
            <dt className="text-on-surface-variant text-[11px] font-medium">Interaction Layer</dt>
            <dd className="font-code-sm font-semibold text-xs mt-1 flex items-center gap-1.5 text-secondary">
              <span className="material-symbols-outlined text-[15px]">
                {result.interaction_available ? "check_circle" : "cancel"}
              </span>
              {result.interaction_available ? "Active (Peer Cascades)" : "Unavailable"}
            </dd>
          </div>
          <div className="bg-surface-container-low/70 p-3 rounded-lg border border-outline-variant/50">
            <dt className="text-on-surface-variant text-[11px] font-medium">Benchmark Dataset</dt>
            <dd className="font-code-sm font-semibold text-xs mt-1 text-on-surface">
              UPFD (PolitiFact)
            </dd>
          </div>
          <div className="bg-surface-container-low/70 p-3 rounded-lg border border-outline-variant/50">
            <dt className="text-on-surface-variant text-[11px] font-medium">Analysis Date</dt>
            <dd className="font-code-sm text-xs mt-1 text-on-surface-variant truncate">
              {new Date(result.created_at).toLocaleDateString()}
            </dd>
          </div>
        </dl>
        {result.attribution_note && (
          <p className="font-code-sm text-code-sm text-xs text-on-surface-variant pt-1">
            {result.attribution_note}
          </p>
        )}
      </div>

      {/* Research Modules & Benchmark Comparison */}
      <BenchmarkComparisonBlock comparison={result.benchmark_comparison} />

      {/* Dual-Layer Graph Interactive Visualization */}
      <DualLayerGraphBlock graph={result.graph} />

      {/* Grounded LLM Explanation */}
      <ExplanationBlock result={result} showToast={showToast} />

      {/* Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-2">
        <button
          className="bg-transparent border border-outline-variant text-on-surface font-label-md px-4 py-2 rounded hover:bg-surface-container transition-colors flex items-center justify-center gap-2"
          type="button"
          onClick={onReset}
        >
          <span className="material-symbols-outlined text-[18px]">add_circle</span>
          Start a new analysis
        </button>
        <div className="flex gap-2 justify-end">
          <ShareButton result={result} showToast={showToast} />
          <ExportButton result={result} showToast={showToast} />
        </div>
      </div>
    </div>
  );
}

function ShareButton({ result, showToast }) {
  async function handleShare() {
    // The real, already-available case reference -- the same URL the
    // workspace's own deep-link (?id=) uses to reopen this exact
    // analysis. Never a fabricated share link.
    const url = `${window.location.origin}/workspace?id=${result.analysis_reference_id}`;
    const shareData = {
      title: "Propagate analysis",
      text: `Propagate analysis result: ${result.verdict} (${result.confidence_band} confidence)`,
      url,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        if (err.name !== "AbortError") {
          showToast("Could not share -- copy the link instead.", "error");
        }
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied to clipboard.", "success");
    } catch {
      showToast("Could not copy the link. Your browser may be blocking clipboard access.", "error");
    }
  }

  return (
    <button
      className="bg-transparent border border-outline-variant text-on-surface font-label-md px-4 py-2 rounded hover:bg-surface-container transition-colors flex items-center gap-2"
      type="button"
      onClick={handleShare}
    >
      <span className="material-symbols-outlined text-[18px]">share</span>
      Share
    </button>
  );
}

function ExportButton({ result, showToast }) {
  function download(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    // Exports exactly the real result object already held in state --
    // no field is invented, relabeled, or filled in beyond what the
    // API actually returned.
    download(
      `propagate-analysis-${result.analysis_reference_id}.json`,
      JSON.stringify(result, null, 2),
      "application/json",
    );
    showToast("Exported as JSON.", "success");
  }

  function handleExportCsv() {
    const rows = [
      ["field", "value"],
      ["analysis_reference_id", result.analysis_reference_id],
      ["verdict", result.verdict],
      ["confidence_band", result.confidence_band],
      ["raw_score", result.raw_score ?? ""],
      ["is_calibrated_prob", result.is_calibrated_prob],
      ["model_version", result.model_version],
      ["propagation_available", result.propagation_available],
      ["interaction_available", result.interaction_available],
      ["explanation_status", result.explanation_status ?? ""],
      ["created_at", result.created_at],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    download(`propagate-analysis-${result.analysis_reference_id}.csv`, csv, "text/csv");
    showToast("Exported as CSV.", "success");
  }

  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        className="bg-primary-container text-on-primary-container font-label-md px-4 py-2 rounded hover:opacity-90 transition-opacity flex items-center gap-2"
        type="button"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="material-symbols-outlined text-[18px]">download</span>
        Export
      </button>
      {open && (
        <div className="absolute right-0 bottom-full mb-2 w-40 bg-surface-container-lowest border border-outline-variant rounded shadow-sm z-50 py-1">
          <button
            className="w-full text-left px-4 py-2 font-body-md text-body-md text-on-surface hover:bg-surface-container transition-colors"
            type="button"
            onClick={() => {
              setOpen(false);
              handleExportJson();
            }}
          >
            JSON
          </button>
          <button
            className="w-full text-left px-4 py-2 font-body-md text-body-md text-on-surface hover:bg-surface-container transition-colors"
            type="button"
            onClick={() => {
              setOpen(false);
              handleExportCsv();
            }}
          >
            CSV
          </button>
        </div>
      )}
    </div>
  );
}

function BenchmarkComparisonBlock({ comparison }) {
  if (!comparison) return null;

  const { baselines = [], cascade_attributes = {} } = comparison;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant pb-3">
        <h4 className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[22px]">science</span>
          <span>Research Modules & Benchmark Alignment</span>
        </h4>
        <span className="font-code-sm text-code-sm text-xs px-2.5 py-1 rounded bg-surface-container-high text-on-surface-variant border border-outline-variant self-start sm:self-auto">
          UPFD Dataset (PolitiFact / GossipCop)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Model Architecture Baselines */}
        <div className="bg-surface-container-low border border-outline-variant rounded p-4 space-y-3">
          <h5 className="font-label-md text-label-md text-on-surface font-semibold flex items-center gap-1.5 text-xs uppercase tracking-wider">
            <span className="material-symbols-outlined text-[16px] text-primary">analytics</span>
            Model Benchmark Comparison
          </h5>
          <div className="space-y-2 text-body-md">
            {baselines.map((b) => (
              <div
                key={b.name}
                className={`flex items-center justify-between p-2.5 rounded text-xs transition-colors ${
                  b.active
                    ? "bg-primary-container/15 border border-primary/50 font-bold text-primary"
                    : "bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="material-symbols-outlined text-[16px]">
                    {b.active ? "check_circle" : "radio_button_unchecked"}
                  </span>
                  <span className="truncate">{b.name}</span>
                </div>
                <div className="font-code-sm shrink-0 flex items-center gap-2.5 text-[11px]">
                  <span>Acc: {(b.accuracy * 100).toFixed(1)}%</span>
                  {b.roc_auc && <span className="opacity-80">AUC: {b.roc_auc.toFixed(3)}</span>}
                </div>
              </div>
            ))}
          </div>
          <p className="font-code-sm text-code-sm text-on-surface-variant text-[11px] pt-1 leading-normal">
            Dual-Layer RGCN message-passing incorporates relational social propagation, outperforming text-only baselines.
          </p>
        </div>

        {/* UPFD Cascade Topological Attributes */}
        <div className="bg-surface-container-low border border-outline-variant rounded p-4 space-y-3">
          <h5 className="font-label-md text-label-md text-on-surface font-semibold flex items-center gap-1.5 text-xs uppercase tracking-wider">
            <span className="material-symbols-outlined text-[16px] text-primary">account_tree</span>
            Cascade Attributes (UPFD Topology)
          </h5>
          <dl className="grid grid-cols-2 gap-2 text-body-md">
            <div className="bg-surface-container-lowest p-2.5 rounded border border-outline-variant/60">
              <dt className="text-on-surface-variant text-[11px] font-label-md">Diffusion Pattern</dt>
              <dd className="font-semibold text-on-surface text-xs truncate mt-0.5" title={cascade_attributes.diffusion_pattern}>
                {cascade_attributes.diffusion_pattern || "Dual-Layer"}
              </dd>
            </div>
            <div className="bg-surface-container-lowest p-2.5 rounded border border-outline-variant/60">
              <dt className="text-on-surface-variant text-[11px] font-label-md">Cascade Depth</dt>
              <dd className="font-code-sm text-on-surface text-xs font-semibold mt-0.5">
                {cascade_attributes.max_depth || 2} hops
              </dd>
            </div>
            <div className="bg-surface-container-lowest p-2.5 rounded border border-outline-variant/60">
              <dt className="text-on-surface-variant text-[11px] font-label-md">Direct Propagation</dt>
              <dd className="font-code-sm text-primary text-xs font-semibold mt-0.5">
                {cascade_attributes.direct_shares || 0} edges ({Math.round((1 - (cascade_attributes.inherited_ratio || 0)) * 100)}%)
              </dd>
            </div>
            <div className="bg-surface-container-lowest p-2.5 rounded border border-outline-variant/60">
              <dt className="text-on-surface-variant text-[11px] font-label-md">Peer Interaction</dt>
              <dd className="font-code-sm text-secondary text-xs font-semibold mt-0.5">
                {cascade_attributes.inherited_shares || 0} edges ({Math.round((cascade_attributes.inherited_ratio || 0) * 100)}%)
              </dd>
            </div>
          </dl>
          <p className="font-code-sm text-code-sm text-on-surface-variant text-[11px] pt-1 leading-normal">
            Cascade distribution generated based on empirical PolitiFact and GossipCop fake vs real network patterns.
          </p>
        </div>
      </div>
    </div>
  );
}

function DualLayerGraphBlock({ graph }) {
  const [filterLayer, setFilterLayer] = useState("all"); // "all" | "propagation" | "interaction"
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [showTable, setShowTable] = useState(() => {
    return typeof localStorage !== "undefined" && localStorage.getItem("propagate:pref:table_graph") === "1";
  });
  const [zoom, setZoom] = useState(1);

  if (!graph || !graph.node_ids || graph.node_ids.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
        <h4 className="font-headline-sm text-headline-sm text-on-surface mb-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">hub</span>
          Dual-Layer Graph Cascade
        </h4>
        <p className="font-body-md text-body-md text-on-surface-variant">
          No graph evidence is available for this analysis.
        </p>
      </div>
    );
  }

  const rootIndex = graph.root_index ?? 0;
  const nodeCount = graph.node_ids.length;
  const edges = graph.edges || [];

  const directEdges = edges.filter((e) => e[2] === 0);
  const inheritedEdges = edges.filter((e) => e[2] === 1);

  // Layout positions: compute responsive layout centered at (320, 200)
  const width = 640;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;

  const directNeighborSet = new Set();
  edges.forEach(([src, dst]) => {
    if (src === rootIndex) directNeighborSet.add(dst);
    if (dst === rootIndex) directNeighborSet.add(src);
  });

  const directNodes = graph.node_ids.filter((id) => id !== rootIndex && directNeighborSet.has(id));
  const otherNodes = graph.node_ids.filter((id) => id !== rootIndex && !directNeighborSet.has(id));

  const positions = {};
  positions[rootIndex] = { x: cx, y: cy, role: "root" };

  // Place direct nodes on an orbit of radius 105
  const r1 = 105;
  directNodes.forEach((id, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, directNodes.length) - Math.PI / 2;
    positions[id] = {
      x: cx + r1 * Math.cos(angle),
      y: cy + r1 * Math.sin(angle),
      role: "direct",
      parentAngle: angle,
    };
  });

  // Place other nodes on an outer orbit of radius 165
  const r2 = 165;
  otherNodes.forEach((id, i) => {
    const parentEdge = edges.find(([src, dst]) => dst === id && positions[src]);
    const baseAngle = parentEdge && positions[parentEdge[0]]?.parentAngle !== undefined
      ? positions[parentEdge[0]].parentAngle
      : (2 * Math.PI * i) / Math.max(1, otherNodes.length);
    const jitter = (((id * 43) % 40) - 20) * (Math.PI / 180);
    const finalAngle = baseAngle + jitter;
    positions[id] = {
      x: cx + r2 * Math.cos(finalAngle),
      y: cy + r2 * Math.sin(finalAngle),
      role: "inherited",
    };
  });

  // Filter visible edges based on selected layer
  const visibleEdges = edges.filter(([, , rel]) => {
    if (filterLayer === "propagation") return rel === 0;
    if (filterLayer === "interaction") return rel === 1;
    return true;
  });

  function isEdgeHighlighted(src, dst) {
    if (selectedNodeId === null) return true;
    return src === selectedNodeId || dst === selectedNodeId;
  }

  function isNodeHighlighted(id) {
    if (selectedNodeId === null) return true;
    if (id === selectedNodeId) return true;
    return edges.some(([src, dst]) => (src === selectedNodeId && dst === id) || (dst === selectedNodeId && src === id));
  }

  const selectedNodeInfo = selectedNodeId !== null ? {
    id: selectedNodeId,
    isRoot: selectedNodeId === rootIndex,
    relevance: graph.node_relevance[String(selectedNodeId)] ?? 0,
    role: selectedNodeId === rootIndex
      ? "Root Source Article"
      : directNeighborSet.has(selectedNodeId)
        ? "Direct Propagation Sharer"
        : "Peer Interaction Amplifier",
    connectedEdges: edges.filter(([s, d]) => s === selectedNodeId || d === selectedNodeId),
  } : null;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 space-y-4">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <h4 className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">hub</span>
            <span>Dual-Layer Graph Cascade (Evidence)</span>
          </h4>
          <p className="font-code-sm text-code-sm text-xs text-on-surface-variant mt-0.5">
            {nodeCount} nodes &middot; {edges.length} edges ({directEdges.length} propagation, {inheritedEdges.length} interaction)
            {graph.truncated ? " (truncated to configured limit)" : ""}
          </p>
        </div>

        {/* Layer Filters */}
        <div className="flex items-center gap-1.5 bg-surface-container-high/60 p-1 rounded border border-outline-variant self-start sm:self-auto">
          <button
            type="button"
            className={`font-label-md text-xs px-2.5 py-1 rounded transition-colors ${
              filterLayer === "all"
                ? "bg-surface-container-lowest text-primary font-bold shadow-xs border border-outline-variant/60"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            onClick={() => setFilterLayer("all")}
          >
            All Layers
          </button>
          <button
            type="button"
            className={`font-label-md text-xs px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
              filterLayer === "propagation"
                ? "bg-surface-container-lowest text-primary font-bold shadow-xs border border-outline-variant/60"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            onClick={() => setFilterLayer("propagation")}
          >
            <span className="w-2 h-0.5 bg-primary rounded-full inline-block"></span>
            Propagation
          </button>
          <button
            type="button"
            className={`font-label-md text-xs px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
              filterLayer === "interaction"
                ? "bg-surface-container-lowest text-secondary font-bold shadow-xs border border-outline-variant/60"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
            onClick={() => setFilterLayer("interaction")}
          >
            <span className="w-2 h-0.5 border-t border-dashed border-secondary inline-block"></span>
            Interaction
          </button>
        </div>
      </div>

      {/* SVG Canvas Area */}
      <figure className="relative bg-surface-container-low border border-outline-variant/80 rounded-lg overflow-hidden">
        <figcaption className="sr-only">
          Interactive dual-layer cascade graph with {nodeCount} nodes, {directEdges.length} direct propagation edges, and {inheritedEdges.length} peer interaction edges.
        </figcaption>

        <div className="w-full aspect-[16/10] max-h-[420px] flex items-center justify-center p-2 relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full select-none"
            style={{ transform: `scale(${zoom})`, transformOrigin: "center center", transition: "transform 0.2s ease" }}
          >
            {/* Background grid dots for subtle depth */}
            <defs>
              <pattern id="grid-pattern" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="12" cy="12" r="1" fill="currentColor" className="text-outline-variant/30" />
              </pattern>
            </defs>
            <rect width={width} height={height} fill="url(#grid-pattern)" opacity="0.6" />

            {/* Orbit rings for concentric visual grounding */}
            <circle cx={cx} cy={cy} r={r1} fill="none" stroke="currentColor" className="text-outline-variant/25" strokeDasharray="3 3" />
            <circle cx={cx} cy={cy} r={r2} fill="none" stroke="currentColor" className="text-outline-variant/15" strokeDasharray="3 3" />

            {/* Edges */}
            <g className="edges-group">
              {visibleEdges.map(([src, dst, rel], idx) => {
                const p1 = positions[src];
                const p2 = positions[dst];
                if (!p1 || !p2) return null;

                const isDirect = rel === 0;
                const isHigh = isEdgeHighlighted(src, dst);

                return (
                  <line
                    key={`${src}-${dst}-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isDirect ? "rgb(var(--color-primary))" : "rgb(var(--color-secondary))"}
                    strokeWidth={isHigh ? (isDirect ? 2.5 : 1.8) : 0.8}
                    strokeDasharray={isDirect ? "none" : "4 3"}
                    opacity={isHigh ? (isDirect ? 0.85 : 0.75) : 0.15}
                    style={{ transition: "all 0.2s ease" }}
                  />
                );
              })}
            </g>

            {/* Nodes */}
            <g className="nodes-group">
              {graph.node_ids.map((id) => {
                const pos = positions[id];
                if (!pos) return null;

                const isRoot = id === rootIndex;
                const relScore = graph.node_relevance[String(id)] ?? 0;
                const isHigh = isNodeHighlighted(id);
                const isSelected = selectedNodeId === id;

                const baseRadius = isRoot ? 16 : 7 + Math.round(relScore * 9);

                return (
                  <g
                    key={id}
                    className="cursor-pointer transition-transform duration-150"
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedNodeId((curr) => (curr === id ? null : id))}
                  >
                    {/* Selected or Root outer halo */}
                    {(isSelected || isRoot) && (
                      <circle
                        r={baseRadius + 5}
                        fill="none"
                        stroke={isRoot ? "rgb(var(--color-primary))" : "rgb(var(--color-secondary))"}
                        strokeWidth="1.5"
                        strokeDasharray={isRoot ? "none" : "3 2"}
                        opacity={isHigh ? 0.6 : 0.2}
                      />
                    )}

                    {/* Node Circle */}
                    <circle
                      r={baseRadius}
                      fill={
                        isRoot
                          ? "rgb(var(--color-primary))"
                          : pos.role === "direct"
                            ? "rgb(var(--color-primary-container))"
                            : "rgb(var(--color-surface-container-highest))"
                      }
                      stroke={isSelected ? "rgb(var(--color-on-surface))" : isRoot ? "rgb(var(--color-primary))" : "rgb(var(--color-outline))"}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      opacity={isHigh ? 1 : 0.25}
                    />

                    {/* Node text / icon */}
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      className="font-code-sm text-[10px] select-none pointer-events-none font-semibold"
                      fill={
                        isRoot
                          ? "rgb(var(--color-on-primary))"
                          : pos.role === "direct"
                            ? "rgb(var(--color-on-primary-container))"
                            : "rgb(var(--color-on-surface))"
                      }
                      opacity={isHigh ? 1 : 0.4}
                    >
                      {id}
                    </text>

                    {/* Root label below */}
                    {isRoot && (
                      <text
                        y={baseRadius + 14}
                        textAnchor="middle"
                        className="font-label-md text-[11px] font-bold select-none pointer-events-none"
                        fill="rgb(var(--color-primary))"
                      >
                        Root Article
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Zoom Controls */}
          <div className="absolute right-3 top-3 flex flex-col gap-1 bg-surface-container-lowest/90 backdrop-blur-xs border border-outline-variant/80 rounded p-1 shadow-xs">
            <button
              type="button"
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-container text-on-surface text-sm font-code-sm"
              title="Zoom in"
              onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
            >
              +
            </button>
            <button
              type="button"
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-container text-on-surface text-sm font-code-sm"
              title="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
            >
              &minus;
            </button>
            <button
              type="button"
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-container text-on-surface-variant text-[14px]"
              title="Reset view"
              onClick={() => {
                setZoom(1);
                setSelectedNodeId(null);
              }}
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
            </button>
          </div>
        </div>

        {/* Selected Node Inspector Footer */}
        {selectedNodeInfo && (
          <div className="bg-surface-container-lowest/95 border-t border-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[18px]">
                {selectedNodeInfo.isRoot ? "article" : "person"}
              </span>
              <span className="font-semibold text-on-surface">
                Node {selectedNodeInfo.id}: {selectedNodeInfo.role}
              </span>
              <span className="font-code-sm text-on-surface-variant px-2 py-0.5 rounded bg-surface-container border border-outline-variant">
                Relevance: {(selectedNodeInfo.relevance * 100).toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center gap-3 font-code-sm text-on-surface-variant">
              <span>{selectedNodeInfo.connectedEdges.length} connections</span>
              <button
                type="button"
                className="text-primary hover:underline font-label-md"
                onClick={() => setSelectedNodeId(null)}
              >
                Clear selection
              </button>
            </div>
          </div>
        )}
      </figure>

      {/* Legend & Accessible Table Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs pt-1 border-t border-outline-variant/60">
        <div className="flex flex-wrap items-center gap-4 text-on-surface-variant font-label-md">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-primary inline-block"></span>
            <span>Root Article</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-primary rounded-full inline-block"></span>
            <span>Direct Propagation (Solid)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t border-dashed border-secondary inline-block"></span>
            <span>Peer Interaction (Dashed)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-outline inline-block"></span>
            <span>Size = Relevance</span>
          </div>
        </div>

        <button
          type="button"
          className="text-primary hover:underline font-label-md self-start sm:self-auto flex items-center gap-1"
          onClick={() => setShowTable((v) => !v)}
        >
          <span className="material-symbols-outlined text-[15px]">
            {showTable ? "expand_less" : "table_chart"}
          </span>
          {showTable ? "Hide Accessible Table" : "View Accessible Table"}
        </button>
      </div>

      {/* Accessible Table alternative (WCAG AA) */}
      {showTable && (
        <div className="mt-3 overflow-x-auto max-h-56 overflow-y-auto border border-outline-variant rounded">
          <table className="w-full text-left text-xs font-code-sm" aria-label="Graph nodes and relevance">
            <thead className="bg-surface-container-high border-b border-outline-variant text-on-surface font-semibold sticky top-0">
              <tr>
                <th className="p-2">Node ID</th>
                <th className="p-2">Role</th>
                <th className="p-2">Relevance Score</th>
                <th className="p-2">Connected Neighbors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-on-surface-variant">
              {graph.node_ids.map((id) => {
                const isRoot = id === rootIndex;
                const isDirect = directNeighborSet.has(id);
                const role = isRoot ? "Root Source" : isDirect ? "Direct Sharer" : "Peer Interaction";
                const rel = graph.node_relevance[String(id)] ?? 0;
                const connected = edges.filter(([s, d]) => s === id || d === id);
                return (
                  <tr key={id} className="hover:bg-surface-container">
                    <td className="p-2 font-bold text-on-surface">{id} {isRoot && "(Root)"}</td>
                    <td className="p-2">{role}</td>
                    <td className="p-2">{rel.toFixed(4)}</td>
                    <td className="p-2">{connected.map(([s, d]) => (s === id ? d : s)).join(", ") || "none"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ExplanationBlock({ result, showToast }) {
  const [retrying, setRetrying] = useState(false);
  const [retried, setRetried] = useState(false);
  const [retryError, setRetryError] = useState("");

  async function handleRetry() {
    setRetrying(true);
    setRetryError("");
    try {
      await retryExplanation(result.analysis_reference_id);
      setRetried(true);
      showToast("Explanation retry queued.", "success");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Retry failed — try again.";
      setRetryError(msg);
      showToast(msg, "error");
    } finally {
      setRetrying(false);
    }
  }

  const exp = result.explanation;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant pb-3">
        <h4 className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[22px]">psychology</span>
          <span>Analysis Explanation (Why this Result)</span>
        </h4>
        <span className="font-label-md text-label-md text-xs px-2.5 py-0.5 rounded bg-primary-container/15 text-primary border border-primary/30 self-start sm:self-auto">
          Backed by Research & Dataset
        </span>
      </div>

      {exp ? (
        <div className="space-y-4">
          <div className="bg-surface-container-low border border-outline-variant/70 rounded p-4">
            <h5 className="font-label-md text-label-md text-xs uppercase tracking-wider text-on-surface-variant font-semibold mb-1.5 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[15px] text-primary">lightbulb</span>
              Reasoning Summary
            </h5>
            <p className="font-body-md text-body-md text-on-surface leading-relaxed">{exp.summary}</p>
          </div>

          {exp.supporting_signals?.length > 0 && (
            <div className="space-y-2">
              <h5 className="font-label-md text-label-md text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
                Supporting Evidence Signals
              </h5>
              <div className="grid grid-cols-1 gap-2.5">
                {exp.supporting_signals.map((signal, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 bg-surface-container-low border border-outline-variant/60 rounded p-3 text-body-md text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">
                      check_circle
                    </span>
                    <span className="leading-relaxed">{signal}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {exp.uncertainty_note && (
            <div className="flex items-start gap-2.5 bg-surface-container-high/60 border border-outline-variant rounded p-3 text-code-sm text-on-surface-variant text-xs">
              <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0 mt-0.5">
                info
              </span>
              <span>{exp.uncertainty_note}</span>
            </div>
          )}
        </div>
      ) : result.explanation_status === "pending" ? (
        <div className="flex items-center gap-3 py-4 text-on-surface-variant">
          <span className="material-symbols-outlined text-[20px] animate-spin text-primary">sync</span>
          <p className="font-body-md text-body-md">Explanation is currently being generated...</p>
        </div>
      ) : (
        <div className="py-2">
          <p className="font-body-md text-body-md text-on-surface-variant">
            Explanation temporarily unavailable.
          </p>
          {retried ? (
            <p className="mt-3 font-label-md text-label-md text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-primary">hourglass_empty</span>
              Regeneration queued.
            </p>
          ) : (
            <button
              className="mt-3 font-label-md text-label-md border border-outline-variant px-3 py-1.5 rounded hover:bg-surface-container-low transition-colors flex items-center gap-1.5 disabled:opacity-50"
              type="button"
              disabled={retrying}
              onClick={handleRetry}
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              {retryError || (retrying ? "Retrying\u2026" : "Generate Explanation")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
