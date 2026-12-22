import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { Check, Cloud, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import type {
  AIAnalysisResult,
  AttendanceRules,
  AudioSummary,
  CurriculumProgress,
  SessionSnapshot,
  SignalWeights,
  StudentRecord,
  ViewKey,
} from "./types";
import { buildAnonymizedPayload, recomputeTimeline } from "./lib/analytics";
import {
  CURRICULUM_OBJECTIVES,
  createArchiveSeedSessions,
  createInitialSession,
} from "./lib/curriculumData";
import {
  DEFAULT_PROGRESS,
  clearAllLocalData,
  loadCurrentSession,
  loadProgress,
  loadQuizScore,
  loadSavedSessions,
  saveCurrentSession,
  saveProgress,
  saveQuizScore,
  saveSessionsArchive,
} from "./lib/storage";
import { auth, googleProvider } from "./lib/firebase";
import {
  deleteCloudSession,
  loadCloudCurriculum,
  loadCloudSessions,
  saveCloudCurriculum,
  saveCloudSession,
} from "./lib/cloudSync";
import { OverviewView } from "./components/OverviewView";
import { FoundationsView } from "./components/FoundationsView";
import { AttendanceView } from "./components/AttendanceView";
import { EngagementView } from "./components/EngagementView";
import { InsightsView } from "./components/InsightsView";
import { SessionsView } from "./components/SessionsView";

const BREADCRUMB_LABELS: Record<ViewKey, string> = {
  overview: "Overview",
  foundations: "01. Multimodal AI Foundations",
  attendance: "02. Automated Attendance",
  engagement: "03. Engagement Patterns",
  insights: "04. Insights & AI Ethics",
  sessions: "05. Sessions & Offline Archive",
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [session, setSession] = useState<SessionSnapshot>(() => loadCurrentSession());
  const [savedSessions, setSavedSessions] = useState<SessionSnapshot[]>(() =>
    loadSavedSessions(),
  );
  const [progress, setProgress] = useState<CurriculumProgress>(() => loadProgress());
  const [quizScore, setQuizScore] = useState<number | null>(() => loadQuizScore());

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "error">("idle");
  const [syncError, setSyncError] = useState<string | null>(null);
  const hydratedUidRef = useRef<string | null>(null);

  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Local offline persistence always runs
  useEffect(() => {
    saveCurrentSession(session);
  }, [session]);

  useEffect(() => {
    saveSessionsArchive(savedSessions);
  }, [savedSessions]);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Firebase Auth listener & initial cloud hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);

      if (!nextUser) {
        hydratedUidRef.current = null;
        setSyncState("idle");
        return;
      }

      if (hydratedUidRef.current === nextUser.uid) return;
      hydratedUidRef.current = nextUser.uid;
      setSyncState("syncing");

      try {
        const [cloudCurriculum, cloudSessions] = await Promise.all([
          loadCloudCurriculum(nextUser.uid),
          loadCloudSessions(nextUser.uid),
        ]);

        if (cloudCurriculum.progress) {
          setProgress((prev) => ({
            foundations: prev.foundations || cloudCurriculum.progress!.foundations,
            attendance: prev.attendance || cloudCurriculum.progress!.attendance,
            engagement: prev.engagement || cloudCurriculum.progress!.engagement,
            insights: prev.insights || cloudCurriculum.progress!.insights,
            sessions: prev.sessions || cloudCurriculum.progress!.sessions,
          }));
        }
        if (cloudCurriculum.quizScore !== null) {
          setQuizScore((prev) => (prev === null ? cloudCurriculum.quizScore : Math.max(prev, cloudCurriculum.quizScore!)));
        }

        if (cloudSessions.length > 0) {
          setSavedSessions((prev) => {
            const byId = new Map<string, SessionSnapshot>();
            cloudSessions.forEach((s) => byId.set(s.id, s));
            prev.forEach((s) => {
              if (!byId.has(s.id)) byId.set(s.id, s);
            });
            return Array.from(byId.values()).sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1));
          });
        }
        setSyncState("idle");
      } catch (err) {
        setSyncState("error");
        setSyncError(
          err instanceof Error ? err.message : "Could not load cloud data from Firestore.",
        );
      }
    });
    return unsubscribe;
  }, []);

  // Debounced cloud sync for curriculum progress & quiz score when signed in
  useEffect(() => {
    if (!authReady || !user || hydratedUidRef.current !== user.uid) return;
    const handle = window.setTimeout(() => {
      saveCloudCurriculum(user.uid, progress, quizScore).catch(() => {
        setSyncState("error");
      });
    }, 1200);
    return () => window.clearTimeout(handle);
  }, [authReady, user, progress, quizScore]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast("Signed in — cloud sync enabled for anonymized records");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign-in was canceled.";
      if (!message.includes("popup-closed-by-user")) {
        setSyncError(message);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast("Signed out — continuing in local-only mode");
    } finally {
      setAuthBusy(false);
    }
  };

  const markComplete = (key: Exclude<ViewKey, "overview">) => {
    setProgress((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const handleToggleObjective = (key: Exclude<ViewKey, "overview">) => {
    setProgress((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleNavigate = (view: ViewKey) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleUpdateWeights = (weights: SignalWeights) => {
    setSession((prev) => ({
      ...prev,
      weights,
      timeline: recomputeTimeline(prev.timeline, weights),
    }));
  };

  const handleUpdateRules = (rules: AttendanceRules) => {
    setSession((prev) => ({ ...prev, rules }));
  };

  const handleUpdateStudents = (students: StudentRecord[]) => {
    setSession((prev) => ({ ...prev, students }));
  };

  const handleUpdateAudio = (audio: AudioSummary) => {
    setSession((prev) => ({ ...prev, audio }));
  };

  const handleQuizComplete = (score: number) => {
    setQuizScore(score);
    saveQuizScore(score);
    markComplete("foundations");
  };

  const handleRequestAnalysis = async (focusQuestion: string) => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    if (activeView !== "insights") {
      handleNavigate("insights");
    }
    try {
      const response = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telemetry: buildAnonymizedPayload(session),
          focusQuestion,
        }),
      });
      const data = (await response.json()) as {
        analysis?: Omit<AIAnalysisResult, "generatedAt" | "model" | "sanitizedPayload">;
        sanitizedPayload?: Record<string, unknown>;
        generatedAt?: string;
        model?: string;
        error?: string;
      };
      if (!response.ok || !data.analysis) {
        setAnalysisError(data.error ?? "Unable to generate AI teaching insights.");
        return;
      }

      const fullResult: AIAnalysisResult = {
        ...data.analysis,
        generatedAt: data.generatedAt ?? new Date().toISOString(),
        model: data.model ?? "gemini-helium",
        sanitizedPayload: data.sanitizedPayload ?? buildAnonymizedPayload(session),
      };
      setSession((prev) => ({ ...prev, analysis: fullResult, evaluations: {} }));
      markComplete("insights");
      showToast("AI insights updated from anonymized metrics");
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Network error while requesting insights.",
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleSaveSnapshot = async () => {
    const snapshot: SessionSnapshot = {
      ...session,
      id: `sess-${Date.now()}`,
      dateISO: new Date().toISOString(),
    };
    setSavedSessions((prev) => [snapshot, ...prev]);
    markComplete("sessions");

    if (user) {
      setSyncState("syncing");
      try {
        await saveCloudSession(user.uid, snapshot);
        setSyncState("idle");
        showToast("Snapshot saved locally & synced to Firestore");
      } catch (err) {
        setSyncState("error");
        setSyncError(
          err instanceof Error ? err.message : "Saved locally, but cloud sync failed.",
        );
        showToast("Saved locally (cloud sync failed)");
      }
    } else {
      showToast("Session snapshot saved offline");
    }
  };

  const handleLoadSnapshot = (id: string) => {
    const found = savedSessions.find((s) => s.id === id);
    if (!found) return;
    setSession(found);
    showToast(`Loaded ${found.courseCode} snapshot`);
    handleNavigate("overview");
  };

  const handleDeleteSnapshot = async (id: string) => {
    setSavedSessions((prev) => prev.filter((s) => s.id !== id));
    if (user) {
      setSyncState("syncing");
      try {
        await deleteCloudSession(user.uid, id);
        setSyncState("idle");
      } catch {
        setSyncState("error");
      }
    }
  };

  const handleClearAllData = () => {
    clearAllLocalData();
    setSession(createInitialSession());
    setSavedSessions(createArchiveSeedSessions());
    setProgress(DEFAULT_PROGRESS);
    setQuizScore(null);
    setAnalysisError(null);
    showToast("Local archive reset");
  };

  const completedCount = Object.values(progress).filter(Boolean).length;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <button
            type="button"
            onClick={() => handleNavigate("overview")}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            ClassPulse AI
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="text-[#64748B] hover:text-[#0F172A] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 space-y-1 px-3" aria-label="Curriculum navigation">
          <button
            type="button"
            onClick={() => handleNavigate("overview")}
            className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === "overview"
                ? "bg-[#0F4C81]/8 text-[#0F4C81]"
                : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            }`}
          >
            <span>Overview</span>
          </button>

          <p className="px-3 pb-1 pt-4 text-[11px] font-medium text-[#64748B]">
            Curriculum Modules
          </p>

          {CURRICULUM_OBJECTIVES.map((obj) => {
            const isActive = activeView === obj.key;
            const isDone = progress[obj.key];
            return (
              <button
                key={obj.key}
                type="button"
                onClick={() => handleNavigate(obj.key)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#0F4C81]/8 text-[#0F4C81]"
                    : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                }`}
              >
                <span className="truncate whitespace-nowrap">{obj.shortTitle}</span>
                {isDone && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-label="Completed" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-4 border-t border-[#E2E8F0] p-5">
        {/* Curriculum Progress */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F172A]">Curriculum Progress</span>
            <span className="font-mono text-[#475569] tabular-nums">{completedCount}/5</span>
          </div>
          <div className="mt-2 h-1.5 w-full bg-[#E2E8F0]">
            <div
              className="h-full bg-[#0F4C81] transition-transform origin-left"
              style={{ width: `${(completedCount / 5) * 100}%` }}
            />
          </div>
        </div>

        {/* Firebase Auth & Cloud Sync Controls */}
        <div className="border-t border-[#E2E8F0] pt-4">
          {user ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#0F172A]">
                    {user.displayName || user.email}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-[#059669]">
                    <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {syncState === "syncing"
                      ? "Syncing..."
                      : syncState === "error"
                        ? "Sync issue"
                        : "Firestore synced"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignOut}
                  className="border border-[#CBD5E1] p-1.5 text-[#475569] hover:border-[#0F4C81] hover:text-[#0F172A]"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
              {syncError && (
                <p className="break-words text-[11px] text-[#DC2626]">{syncError}</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled={!authReady || authBusy}
                onClick={handleGoogleSignIn}
                className="flex w-full items-center justify-center gap-1.5 border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0F4C81] hover:bg-[#F8FAFC] disabled:opacity-60 whitespace-nowrap"
              >
                <Cloud className="h-3.5 w-3.5 text-[#0F4C81]" aria-hidden="true" />
                {authBusy ? "Signing in..." : "Sign in to Sync"}
              </button>
              {syncError && (
                <p className="break-words text-[11px] text-[#DC2626]">{syncError}</p>
              )}
            </div>
          )}
          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
            {user ? "Only anonymized metrics sync" : "Stored locally on device"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#E2E8F0] bg-[#FFFFFF] lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-[#E2E8F0] bg-[#FFFFFF]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur-xs sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="text-[#475569] hover:text-[#0F172A] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate text-sm text-[#64748B]">
              <span>Workspace</span>
              <span className="mx-2 text-[#CBD5E1]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#0F172A]">
                {BREADCRUMB_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void handleSaveSnapshot();
              }}
              className="hidden border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 sm:inline-flex"
            >
              Save Session
            </button>
            <button
              type="button"
              disabled={analysisLoading}
              onClick={() =>
                handleRequestAnalysis(
                  "Summarize attendance reliability, flag the sharpest attention dip, and suggest one practical next-class adjustment.",
                )
              }
              className="bg-[#0F4C81] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] hover:bg-[#0C3D68] disabled:bg-[#94A3B8] whitespace-nowrap shrink-0"
            >
              {analysisLoading ? "Analyzing..." : "Run AI Analysis"}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-8">
          {toastMsg && (
            <div className="mb-6 border border-[#059669]/40 bg-[#059669]/8 px-4 py-2 text-xs font-medium text-[#065F46]">
              {toastMsg}
            </div>
          )}

          {activeView === "overview" && (
            <OverviewView
              session={session}
              progress={progress}
              onNavigate={handleNavigate}
              onToggleObjective={handleToggleObjective}
            />
          )}

          {activeView === "foundations" && (
            <FoundationsView
              session={session}
              quizScore={quizScore}
              onUpdateWeights={handleUpdateWeights}
              onQuizComplete={handleQuizComplete}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === "attendance" && (
            <AttendanceView
              session={session}
              onUpdateRules={handleUpdateRules}
              onUpdateStudents={handleUpdateStudents}
              onMarkComplete={() => markComplete("attendance")}
            />
          )}

          {activeView === "engagement" && (
            <EngagementView
              session={session}
              onUpdateAudio={handleUpdateAudio}
              onMarkComplete={() => markComplete("engagement")}
            />
          )}

          {activeView === "insights" && (
            <InsightsView
              session={session}
              onSaveAnalysis={(analysis) => setSession((prev) => ({ ...prev, analysis }))}
              onUpdateEvaluation={(idx, evaluation) =>
                setSession((prev) => ({
                  ...prev,
                  evaluations: { ...prev.evaluations, [idx]: evaluation },
                }))
              }
              onMarkComplete={() => markComplete("insights")}
              externalLoading={analysisLoading}
              externalError={analysisError}
              onRequestAnalysis={handleRequestAnalysis}
            />
          )}

          {activeView === "sessions" && (
            <SessionsView
              currentSession={session}
              savedSessions={savedSessions}
              onUpdateSessionMeta={(title, courseCode, notes) =>
                setSession((prev) => ({ ...prev, title, courseCode, notes }))
              }
              onSaveSnapshot={() => {
                void handleSaveSnapshot();
              }}
              onLoadSnapshot={handleLoadSnapshot}
              onDeleteSnapshot={(id) => {
                void handleDeleteSnapshot(id);
              }}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
