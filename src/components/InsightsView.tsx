import { useState } from "react";
import { AlertTriangle, Check, Eye, EyeOff, RefreshCw } from "lucide-react";
import type {
  AIAnalysisResult,
  DecisionState,
  InsightEvaluation,
  SessionSnapshot,
} from "../types";
import { buildAnonymizedPayload } from "../lib/analytics";

interface InsightsViewProps {
  session: SessionSnapshot;
  onSaveAnalysis: (analysis: AIAnalysisResult) => void;
  onUpdateEvaluation: (index: number, evaluation: InsightEvaluation) => void;
  onMarkComplete: () => void;
  externalLoading: boolean;
  externalError: string | null;
  onRequestAnalysis: (focusQuestion: string) => Promise<void>;
}

const DEFAULT_EVAL: InsightEvaluation = {
  relevance: 4,
  consistency: 4,
  usefulness: 4,
  decision: "Pending",
  note: "",
};

const DECISION_OPTIONS: DecisionState[] = [
  "Pending",
  "Approved",
  "Needs Revision",
  "Rejected",
];

export function InsightsView({
  session,
  onUpdateEvaluation,
  onMarkComplete,
  externalLoading,
  externalError,
  onRequestAnalysis,
}: InsightsViewProps) {
  const [focusQuestion, setFocusQuestion] = useState(
    "Where did attention dip most sharply, and what 5-minute active learning intervention would address it?",
  );
  const [showAuditPayload, setShowAuditPayload] = useState(false);

  const analysis = session.analysis;
  const previewPayload = buildAnonymizedPayload(session);

  // Compute human-in-the-loop Trust & Governance Index strictly from user ratings
  const evalEntries = analysis
    ? analysis.insights.map((_, i) => session.evaluations[i] ?? DEFAULT_EVAL)
    : [];
  const reviewedCount = evalEntries.filter((e) => e.decision !== "Pending").length;
  const meanRubricScore =
    evalEntries.length > 0
      ? evalEntries.reduce((sum, e) => sum + (e.relevance + e.consistency + e.usefulness) / 3, 0) /
        evalEntries.length
      : 0;
  const trustPercent = Math.round((meanRubricScore / 5) * 100);

  const updateField = <K extends keyof InsightEvaluation>(
    idx: number,
    key: K,
    value: InsightEvaluation[K],
  ) => {
    const current = session.evaluations[idx] ?? DEFAULT_EVAL;
    onUpdateEvaluation(idx, { ...current, [key]: value });
    onMarkComplete();
  };

  const decisionColor = (decision: DecisionState) => {
    if (decision === "Approved") return "text-[#059669]";
    if (decision === "Needs Revision") return "text-[#D97706]";
    if (decision === "Rejected") return "text-[#DC2626]";
    return "text-[#64748B]";
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium text-[#0F4C81]">
          Module 04 · AI Ethics and Governance · Critical Thinking · Communication
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
          Teaching Insights &amp; Ethics Evaluator
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#475569]">
          Generate timestamped teaching insights strictly from anonymized aggregate metrics, then
          audit every recommendation for relevance, data consistency, and pedagogical usefulness
          before adopting it.
        </p>
      </header>

      {/* Generation Controls & Privacy Audit */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <label htmlFor="focus-q" className="block text-xs font-medium text-[#0F172A]">
          Educator Focus Question (Optional)
        </label>
        <textarea
          id="focus-q"
          rows={2}
          value={focusQuestion}
          onChange={(e) => setFocusQuestion(e.target.value)}
          className="mt-2 w-full border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={externalLoading}
              onClick={() => onRequestAnalysis(focusQuestion)}
              className="inline-flex items-center gap-1.5 bg-[#0F4C81] px-4 py-2 text-sm font-medium text-[#FFFFFF] hover:bg-[#0C3D68] disabled:bg-[#94A3B8]"
            >
              <RefreshCw
                className={`h-4 w-4 ${externalLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {externalLoading
                ? "Analyzing Telemetry..."
                : analysis
                  ? "Regenerate AI Insights"
                  : "Generate AI Teaching Insights"}
            </button>
            <button
              type="button"
              onClick={() => setShowAuditPayload((v) => !v)}
              className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              {showAuditPayload ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide Privacy Audit
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Inspect Payload Sent
                </>
              )}
            </button>
          </div>
          <span className="text-xs text-[#64748B]">
            0 names · 0 faces · 0 audio clips transmitted
          </span>
        </div>

        {externalError && (
          <div className="mt-4 flex items-start gap-2 border border-[#DC2626]/40 bg-[#DC2626]/5 p-3 text-xs text-[#991B1B]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{externalError}</span>
          </div>
        )}

        {showAuditPayload && (
          <pre className="mt-4 max-h-64 overflow-auto border border-[#E2E8F0] bg-[#0F172A] p-4 font-mono text-xs text-[#E2E8F0]">
            {JSON.stringify(analysis?.sanitizedPayload ?? previewPayload, null, 2)}
          </pre>
        )}
      </section>

      {/* Results & Human-in-the-Loop Rubric */}
      {!analysis ? (
        <section className="border border-dashed border-[#CBD5E1] bg-[#FFFFFF] p-10 text-center">
          <h2 className="text-base font-semibold text-[#0F172A]">
            No AI teaching insights generated for this session yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#475569]">
            Click &ldquo;Generate AI Teaching Insights&rdquo; above to call the reasoning agent
            with your anonymized classroom metrics and begin the ethical evaluation rubric.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Executive Summary + Governance Tally */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-8">
              <p className="text-xs font-medium text-[#0F4C81]">
                {analysis.overallEngagementVerdict} · Generated via {analysis.model} ·{" "}
                {new Date(analysis.generatedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
              <h2 className="mt-2 text-xl font-semibold text-[#0F172A]">Executive Summary</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                {analysis.executiveSummary}
              </p>
              <div className="mt-4 border-t border-[#E2E8F0] pt-4">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Suggested 5-Minute Next Activity
                </p>
                <p className="mt-1 text-sm text-[#475569]">{analysis.suggestedNextActivity}</p>
              </div>
            </div>

            <div className="flex flex-col justify-between border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-4">
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Educator Evaluation Rubric Summary
                </p>
                <p className="mt-2 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
                  {trustPercent}%
                </p>
                <p className="mt-1 text-xs text-[#475569] tabular-nums">
                  Mean {meanRubricScore.toFixed(1)} / 5.0 across {analysis.insights.length} insights
                </p>
              </div>
              <div className="mt-5 space-y-1.5 border-t border-[#E2E8F0] pt-4 text-xs text-[#475569] tabular-nums">
                <div className="flex justify-between">
                  <span>Reviewed decisions</span>
                  <span className="font-mono font-medium text-[#0F172A]">
                    {reviewedCount} / {analysis.insights.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Approved</span>
                  <span className="font-mono font-medium text-[#059669]">
                    {evalEntries.filter((e) => e.decision === "Approved").length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Flagged for revision</span>
                  <span className="font-mono font-medium text-[#D97706]">
                    {evalEntries.filter((e) => e.decision === "Needs Revision").length}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Insight Cards + Inline Rubric Scoring */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-[#0F172A]">
              Evidence-Backed Insights &amp; Human Review
            </h2>
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] bg-[#FFFFFF]">
              {analysis.insights.map((item, idx) => {
                const ev = session.evaluations[idx] ?? DEFAULT_EVAL;
                return (
                  <article key={`${item.title}-${idx}`} className="p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="max-w-3xl">
                        <p className="font-mono text-xs text-[#64748B] tabular-nums">
                          {item.timeWindow} · {item.signalSource} · Confidence: {item.confidence} ·{" "}
                          <span className={decisionColor(ev.decision)}>{ev.decision}</span>
                        </p>
                        <h3 className="mt-1 text-base font-semibold text-[#0F172A]">{item.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                          {item.observation}
                        </p>
                        <p className="mt-2 text-sm text-[#0F172A]">
                          <strong className="font-semibold">Recommendation:</strong>{" "}
                          {item.recommendation}
                        </p>
                        <p className="mt-1.5 font-mono text-xs text-[#0F4C81] tabular-nums">
                          Evidence metric: {item.evidenceMetric}
                        </p>
                      </div>
                    </div>

                    {/* Evaluation Rubric Controls */}
                    <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                      {(["relevance", "consistency", "usefulness"] as const).map((metric) => (
                        <div key={metric}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="capitalize font-medium text-[#475569]">{metric}</span>
                            <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                              {ev[metric]} / 5
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={5}
                            step={1}
                            value={ev[metric]}
                            onChange={(e) => updateField(idx, metric, Number(e.target.value))}
                            className="w-full"
                          />
                        </div>
                      ))}

                      <div>
                        <label
                          htmlFor={`decision-${idx}`}
                          className="mb-1 block text-xs font-medium text-[#475569]"
                        >
                          Governance Decision
                        </label>
                        <select
                          id={`decision-${idx}`}
                          value={ev.decision}
                          onChange={(e) =>
                            updateField(idx, "decision", e.target.value as DecisionState)
                          }
                          className="w-full border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
                        >
                          {DECISION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="mt-3">
                      <input
                        type="text"
                        value={ev.note}
                        onChange={(e) => updateField(idx, "note", e.target.value)}
                        placeholder="Optional instructor critique or context (saved locally)..."
                        className="w-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C81] focus:bg-[#FFFFFF] focus:outline-none"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Bias & Limitation Disclosures */}
          <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Algorithmic Bias &amp; Limitation Disclosures
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[#475569]">
              {analysis.biasAndLimitations.map((caveat, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81]" aria-hidden="true" />
                  <span>{caveat}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
