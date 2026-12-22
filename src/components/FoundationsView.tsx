import { useState } from "react";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import type { SessionSnapshot, SignalWeights, ViewKey } from "../types";
import {
  buildAnonymizedPayload,
  normalizeWeights,
  recomputeTimeline,
} from "../lib/analytics";
import { CONCEPT_QUIZ } from "../lib/curriculumData";
import { EngagementChart } from "./EngagementChart";

interface FoundationsViewProps {
  session: SessionSnapshot;
  quizScore: number | null;
  onUpdateWeights: (weights: SignalWeights) => void;
  onQuizComplete: (score: number) => void;
  onNavigate: (view: ViewKey) => void;
}

export function FoundationsView({
  session,
  quizScore,
  onUpdateWeights,
  onQuizComplete,
  onNavigate,
}: FoundationsViewProps) {
  const [payloadView, setPayloadView] = useState<"anonymized" | "discarded">("anonymized");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(quizScore !== null);

  const normalized = normalizeWeights(session.weights);
  const timeline = recomputeTimeline(session.timeline, session.weights);
  const anonymizedPayload = buildAnonymizedPayload(session);

  const handleWeightSlider = (key: keyof SignalWeights, rawValue: number) => {
    const next = { ...session.weights, [key]: rawValue / 100 };
    onUpdateWeights(next);
  };

  const handleSubmitQuiz = () => {
    let score = 0;
    CONCEPT_QUIZ.forEach((q) => {
      if (answers[q.id] === q.correctIndex) score += 1;
    });
    setSubmitted(true);
    onQuizComplete(score);
  };

  const computedScore = submitted
    ? Object.keys(answers).length === CONCEPT_QUIZ.length
      ? CONCEPT_QUIZ.filter((q) => answers[q.id] === q.correctIndex).length
      : quizScore ?? 0
    : 0;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium text-[#0F4C81]">
          Module 01 · Generative AI · LLMs · AI Solution Design · Problem Solving
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
          Multimodal AI Foundations
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#475569]">
          Explore how three independent signals — local visual presence, on-device acoustic energy,
          and interaction cadence — fuse into one interpretable classroom engagement curve before an
          LLM reasoning agent ever sees the data.
        </p>
      </header>

      {/* Architecture Visual + Three-Stage Pipeline */}
      <section className="overflow-hidden border border-[#E2E8F0] bg-[#FFFFFF]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] lg:col-span-6 lg:border-b-0 lg:border-r">
            <img
              src="/src/assets/images/multimodal_pipeline_diagram_1797948635333.jpg"
              alt="Schematic diagram illustrating geometric vision outlines fusing into acoustic waveforms and structured data nodes"
              referrerPolicy="no-referrer"
              className="h-full min-h-[220px] w-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center divide-y divide-[#E2E8F0] p-6 lg:col-span-6">
            <div className="pb-4">
              <p className="font-mono text-xs text-[#0F4C81]">Stage 1 · Edge Vision</p>
              <h2 className="mt-1 text-base font-semibold text-[#0F172A]">
                Frame-to-count extraction in browser memory
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Presence zones and posture motion produce numeric counts (0–100). Raw pixels are
                overwritten on the very next animation tick.
              </p>
            </div>
            <div className="py-4">
              <p className="font-mono text-xs text-[#059669]">Stage 2 · Local Audio DSP</p>
              <h2 className="mt-1 text-base font-semibold text-[#0F172A]">
                RMS energy, speech ratio, and turn-taking
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Web Audio API frequency bins measure conversational rhythm without recording speech
                transcripts or voiceprints.
              </p>
            </div>
            <div className="pt-4">
              <p className="font-mono text-xs text-[#475569]">Stage 3 · Reasoning Agent</p>
              <h2 className="mt-1 text-base font-semibold text-[#0F172A]">
                Structured synthesis over aggregate JSON
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Only anonymized numeric summaries reach the server-side Gemini endpoint to produce
                timestamped pedagogical recommendations.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Signal Fusion Sandbox */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-5">
          <h2 className="text-lg font-semibold text-[#0F172A]">Interactive Fusion Formula</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Adjust how strongly each modality contributes to the composite engagement index. Weights
            normalize automatically to 100%.
          </p>

          <div className="mt-4 border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#0F172A] tabular-nums">
            E(t) = {normalized.visual.toFixed(2)}·V(t) + {normalized.audio.toFixed(2)}·A(t) +{" "}
            {normalized.interaction.toFixed(2)}·I(t)
          </div>

          <div className="mt-6 space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <label htmlFor="w-visual" className="font-medium text-[#0F172A]">
                  Visual Presence Weight
                </label>
                <span className="font-mono text-xs text-[#0284C7] tabular-nums">
                  {Math.round(normalized.visual * 100)}%
                </span>
              </div>
              <input
                id="w-visual"
                type="range"
                min={0}
                max={100}
                value={Math.round(session.weights.visual * 100)}
                onChange={(e) => handleWeightSlider("visual", Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <label htmlFor="w-audio" className="font-medium text-[#0F172A]">
                  Acoustic Activity Weight
                </label>
                <span className="font-mono text-xs text-[#059669] tabular-nums">
                  {Math.round(normalized.audio * 100)}%
                </span>
              </div>
              <input
                id="w-audio"
                type="range"
                min={0}
                max={100}
                value={Math.round(session.weights.audio * 100)}
                onChange={(e) => handleWeightSlider("audio", Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <label htmlFor="w-interaction" className="font-medium text-[#0F172A]">
                  Interaction Cadence Weight
                </label>
                <span className="font-mono text-xs text-[#D97706] tabular-nums">
                  {Math.round(normalized.interaction * 100)}%
                </span>
              </div>
              <input
                id="w-interaction"
                type="range"
                min={0}
                max={100}
                value={Math.round(session.weights.interaction * 100)}
                onChange={(e) => handleWeightSlider("interaction", Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => onUpdateWeights({ visual: 0.45, audio: 0.35, interaction: 0.2 })}
                className="border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Balanced Seminar
              </button>
              <button
                type="button"
                onClick={() => onUpdateWeights({ visual: 0.65, audio: 0.2, interaction: 0.15 })}
                className="border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Quiet Lecture
              </button>
              <button
                type="button"
                onClick={() => onUpdateWeights({ visual: 0.2, audio: 0.4, interaction: 0.4 })}
                className="border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Group Workshop
              </button>
            </div>
          </div>
        </div>

        <div className="border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-7">
          <h2 className="text-lg font-semibold text-[#0F172A]">Live Recalculated Curve</h2>
          <p className="mt-1 mb-4 text-sm text-[#475569]">
            Observe how shifting weight toward interaction highlights the Q&amp;A rebound at 25m,
            while visual-heavy weighting favors steady lecture seating.
          </p>
          <EngagementChart timeline={timeline} height={240} />
        </div>
      </section>

      {/* Privacy Boundary Inspector */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Privacy Boundary Inspector</h2>
            <p className="mt-1 text-sm text-[#475569]">
              Compare what the reasoning agent actually receives against the biometric fields
              discarded locally.
            </p>
          </div>
          <div className="flex items-center border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setPayloadView("anonymized")}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                payloadView === "anonymized"
                  ? "bg-[#FFFFFF] text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Anonymized Payload Sent
            </button>
            <button
              type="button"
              onClick={() => setPayloadView("discarded")}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                payloadView === "discarded"
                  ? "bg-[#FFFFFF] text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Fields Dropped On Device
            </button>
          </div>
        </div>

        <pre className="mt-4 max-h-64 overflow-auto border border-[#E2E8F0] bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0]">
          {payloadView === "anonymized"
            ? JSON.stringify(anonymizedPayload, null, 2)
            : JSON.stringify(
                {
                  discardedLocally: [
                    "rawVideoFrameRGBA (dropped after presence count)",
                    "croppedFaceThumbnails (never generated)",
                    "biometricFaceEmbeddings (never computed)",
                    "rawAudioWaveformPCM (dropped after RMS & VAD)",
                    "speechTranscriptsAndVoiceprints (never recorded)",
                    "studentLocalAliases (kept solely in localStorage)",
                  ],
                  transmittedCount: "0 bytes of biometric media",
                },
                null,
                2,
              )}
        </pre>
      </section>

      {/* Concept Mastery Check */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Concept Check · Module 01</h2>
            <p className="mt-1 text-sm text-[#475569]">
              Verify your understanding of multimodal fusion and privacy boundaries.
            </p>
          </div>
          {submitted && (
            <span className="font-mono text-sm font-semibold text-[#059669] tabular-nums">
              Score: {computedScore} / {CONCEPT_QUIZ.length}
            </span>
          )}
        </div>

        <div className="mt-6 space-y-6">
          {CONCEPT_QUIZ.map((q, qIdx) => {
            const chosen = answers[q.id];
            const isCorrect = chosen === q.correctIndex;
            return (
              <div key={q.id} className="border-t border-[#E2E8F0] pt-5 first:border-t-0 first:pt-0">
                <p className="text-sm font-semibold text-[#0F172A]">
                  {qIdx + 1}. {q.prompt}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = chosen === optIdx;
                    let cls =
                      "border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:border-[#0F4C81]";
                    if (selected && !submitted) {
                      cls = "border-[#0F4C81] bg-[#0F4C81]/5 text-[#0F172A]";
                    } else if (submitted && optIdx === q.correctIndex) {
                      cls = "border-[#059669] bg-[#059669]/8 text-[#0F172A]";
                    } else if (submitted && selected && !isCorrect) {
                      cls = "border-[#DC2626] bg-[#DC2626]/8 text-[#0F172A]";
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                          if (submitted) setSubmitted(false);
                        }}
                        className={`border p-3 text-left text-xs leading-relaxed transition-colors ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {submitted && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-xs text-[#475569]">
                    {isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                    )}
                    <span>{q.explanation}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
          <button
            type="button"
            disabled={Object.keys(answers).length < CONCEPT_QUIZ.length}
            onClick={handleSubmitQuiz}
            className="bg-[#0F4C81] px-4 py-2 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#0C3D68] disabled:cursor-not-allowed disabled:bg-[#94A3B8]"
          >
            Check Answers
          </button>
          <button
            type="button"
            onClick={() => onNavigate("attendance")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F4C81] hover:underline"
          >
            Continue to Module 02
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
