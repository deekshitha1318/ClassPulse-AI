import { useEffect, useRef, useState } from "react";
import { Check, Copy, Mic, MicOff, Pause, Play } from "lucide-react";
import type { AudioSummary, SessionSnapshot } from "../types";
import { generatePythonBlueprint, recomputeTimeline } from "../lib/analytics";
import { EngagementChart } from "./EngagementChart";

interface EngagementViewProps {
  session: SessionSnapshot;
  onUpdateAudio: (audio: AudioSummary) => void;
  onMarkComplete: () => void;
}

export function EngagementView({
  session,
  onUpdateAudio,
  onMarkComplete,
}: EngagementViewProps) {
  const [audioRunning, setAudioRunning] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveEnergy, setLiveEnergy] = useState(session.audio.meanAcousticEnergy);
  const [copiedCode, setCopiedCode] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const onUpdateAudioRef = useRef(onUpdateAudio);
  const turnCountRef = useRef(session.audio.turnTakingCount);

  useEffect(() => {
    onUpdateAudioRef.current = onUpdateAudio;
  }, [onUpdateAudio]);

  useEffect(() => {
    if (!micActive) {
      turnCountRef.current = session.audio.turnTakingCount;
    }
  }, [micActive, session.audio.turnTakingCount]);

  const timeline = recomputeTimeline(session.timeline, session.weights);
  const pythonBlueprint = generatePythonBlueprint(session);

  // Aggregate phase breakdown
  const phaseBuckets = ["Opening", "Lecture", "Q&A", "Group Lab", "Wrap-Up"].map((phase) => {
    const pts = timeline.filter((t) => t.phase === phase);
    const avg =
      pts.length > 0
        ? Math.round(pts.reduce((sum, p) => sum + p.composite, 0) / pts.length)
        : 0;
    const avgTurns =
      pts.length > 0
        ? (pts.reduce((sum, p) => sum + p.turnTaking, 0) / pts.length).toFixed(1)
        : "0.0";
    const avgSpeech =
      pts.length > 0
        ? Math.round(pts.reduce((sum, p) => sum + p.speechRatio, 0) / pts.length)
        : 0;
    return { phase, windows: pts.length, avg, avgTurns, avgSpeech };
  });

  // Clean up audio context on unmount
  useEffect(() => {
    return () => {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Waveform & FFT spectrum renderer (real microphone or simulated acoustic seminar signal)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastMetricUpdate = 0;
    let activeSpeechTicks = 0;
    let totalTicks = 0;
    let prevSpeaking = false;

    const draw = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      // Subtle gridlines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach((ratio) => {
        ctx.beginPath();
        ctx.moveTo(0, h * ratio);
        ctx.lineTo(w, h * ratio);
        ctx.stroke();
      });

      const barCount = 48;
      let rms = 0;

      if (micActive && analyserRef.current) {
        const freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
        const timeData = new Uint8Array(analyserRef.current.fftSize);
        analyserRef.current.getByteFrequencyData(freqData);
        analyserRef.current.getByteTimeDomainData(timeData);

        let sumSq = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const v = (timeData[i] - 128) / 128;
          sumSq += v * v;
        }
        rms = Math.sqrt(sumSq / timeData.length);
        const scaledEnergy = Math.min(100, Math.round(rms * 280));
        setLiveEnergy(scaledEnergy);

        const barW = w / barCount;
        for (let i = 0; i < barCount; i += 1) {
          const val = freqData[Math.floor((i / barCount) * (freqData.length * 0.6))] / 255;
          const barH = Math.max(3, val * (h * 0.8));
          ctx.fillStyle = val > 0.55 ? "#059669" : "#38BDF8";
          ctx.fillRect(i * barW + 2, h - barH - 8, barW - 4, barH);
        }

        // Waveform overlay
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < timeData.length; i += 4) {
          const x = (i / timeData.length) * w;
          const y = (timeData[i] / 255) * h * 0.6 + h * 0.1;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Update VAD stats every 1.2s locally without keeping any audio
        totalTicks += 1;
        const speaking = scaledEnergy > 22;
        if (speaking) activeSpeechTicks += 1;
        if (speaking && !prevSpeaking) turnCountRef.current += 1;
        prevSpeaking = speaking;

        if (time - lastMetricUpdate > 1200 && totalTicks > 0) {
          lastMetricUpdate = time;
          const speechRatio = Math.round((activeSpeechTicks / totalTicks) * 100);
          onUpdateAudioRef.current({
            speechRatioPercent: speechRatio,
            silenceRatioPercent: Math.max(0, 100 - speechRatio),
            turnTakingCount: turnCountRef.current,
            meanAcousticEnergy: scaledEnergy,
            sourceMode: "microphone",
          });
        }
      } else {
        // Realistic synthetic seminar frequency profile (respects paused state)
        const barW = w / barCount;
        let energySum = 0;
        for (let i = 0; i < barCount; i += 1) {
          const t = audioRunning ? time * 0.0028 : 2.1;
          const voiceBand = Math.exp(-Math.pow((i - 14) / 11, 2));
          const harmonic =
            (Math.sin(t * 2.1 + i * 0.35) * 0.5 + 0.5) *
            (Math.cos(t * 1.1 - i * 0.18) * 0.5 + 0.5);
          const val = Math.min(0.95, 0.08 + voiceBand * harmonic * (audioRunning ? 0.85 : 0.45));
          energySum += val;
          const barH = Math.max(4, val * (h * 0.78));
          ctx.fillStyle = val > 0.52 ? "#059669" : "#38BDF8";
          ctx.fillRect(i * barW + 2, h - barH - 8, barW - 4, barH);
        }
        const computedEnergy = Math.min(95, Math.round((energySum / barCount) * 145));
        if (audioRunning && time - lastMetricUpdate > 500) {
          lastMetricUpdate = time;
          setLiveEnergy(computedEnergy);
        }
      }

      if (audioRunning || micActive) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioRunning, micActive]);

  const startMicrophone = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone access is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);

      micStreamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setMicActive(true);
      setAudioRunning(true);
      onMarkComplete();
    } catch {
      setMicError(
        "Microphone permission declined or unavailable. Use Simulated Seminar Audio to explore acoustic metrics.",
      );
    }
  };

  const stopMicrophone = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    analyserRef.current = null;
    setMicActive(false);
    setAudioRunning(false);
  };

  const handleCopyBlueprint = async () => {
    try {
      await navigator.clipboard.writeText(pythonBlueprint);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
      onMarkComplete();
    } catch {
      // Ignore clipboard failure cleanly
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium text-[#0F4C81]">
          Module 03 · Google Cloud Platform · Vertex AI · Cloud Computing · Python Programming
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
          Classroom Engagement Patterns
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#475569]">
          Correlate acoustic energy, voice activity ratios, and speaker turn-taking with visual
          presence across session phases — then export the equivalent Python and Vertex AI pipeline
          configured with your weights.
        </p>
      </header>

      {/* Local Acoustic Signal Analyzer */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              Local Acoustic Energy &amp; Voice Activity Analyzer
            </h2>
            <p className="text-xs text-[#64748B]">
              {micActive
                ? "Live Web Audio API spectrum · Raw waveform discarded after each frame"
                : "Simulated seminar acoustic profile · Switch to Live Microphone to test locally"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!micActive ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAudioRunning((v) => !v);
                    onMarkComplete();
                  }}
                  className="inline-flex items-center gap-1.5 bg-[#0F4C81] px-3 py-1.5 text-xs font-medium text-[#FFFFFF] hover:bg-[#0C3D68] whitespace-nowrap"
                >
                  {audioRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      Pause Signal
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Animate Signal
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={startMicrophone}
                  className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Use Live Mic
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={stopMicrophone}
                className="inline-flex items-center gap-1.5 border border-[#DC2626] px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/5 whitespace-nowrap"
              >
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                Stop Mic
              </button>
            )}
          </div>
        </div>

        {micError && (
          <p className="mb-3 border border-[#D97706]/40 bg-[#D97706]/8 px-3 py-2 text-xs text-[#92400E]">
            {micError}
          </p>
        )}

        <canvas
          ref={canvasRef}
          width={860}
          height={180}
          className="h-auto w-full border border-[#E2E8F0] bg-[#0F172A]"
        />

        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#E2E8F0] pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#64748B]">Acoustic Energy</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {liveEnergy} / 100
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Speech Ratio</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#059669] tabular-nums">
              {session.audio.speechRatioPercent}%
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Silence Ratio</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#475569] tabular-nums">
              {session.audio.silenceRatioPercent}%
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Speaker Turn-Taking</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F4C81] tabular-nums">
              {session.audio.turnTakingCount} turns
            </p>
          </div>
        </div>
      </section>

      {/* Time-Series & Phase Breakdown */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Attention Fluctuations Across Session Windows
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Amber nodes indicate composite dips below 60. Toggle individual series to compare
            visual posture against acoustic participation.
          </p>
        </div>
        <EngagementChart timeline={timeline} height={260} />

        <div className="overflow-x-auto border border-[#E2E8F0] bg-[#FFFFFF]">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <th className="px-4 py-2.5 font-medium">Instructional Phase</th>
                <th className="px-4 py-2.5 text-right font-medium">5m Windows</th>
                <th className="px-4 py-2.5 text-right font-medium">Mean Speech Ratio</th>
                <th className="px-4 py-2.5 text-right font-medium">Avg Turns / Window</th>
                <th className="px-4 py-2.5 text-right font-medium">Mean Engagement</th>
                <th className="w-44 px-4 py-2.5 font-medium">Relative Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {phaseBuckets.map((row) => (
                <tr key={row.phase} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-2.5 font-medium text-[#0F172A]">{row.phase}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#64748B] tabular-nums">
                    {row.windows}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#475569] tabular-nums">
                    {row.avgSpeech}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#475569] tabular-nums">
                    {row.avgTurns}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                    {row.avg}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="h-2 w-full bg-[#E2E8F0]">
                      <div
                        className="h-full transition-transform origin-left"
                        style={{
                          width: `${Math.min(100, row.avg)}%`,
                          backgroundColor: row.avg >= 70 ? "#059669" : row.avg >= 55 ? "#0F4C81" : "#D97706",
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Python & Vertex AI Pipeline Blueprint */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              Python &amp; Vertex AI Pipeline Blueprint
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Automatically synced with your Module 01 fusion weights and Module 02 attendance
              thresholds for local edge capture + GCP/Vertex AI reasoning deployment.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyBlueprint}
            className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            {copiedCode ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                Copied Python
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Blueprint
              </>
            )}
          </button>
        </div>

        <pre className="mt-4 max-h-96 overflow-auto border border-[#E2E8F0] bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0]">
          {pythonBlueprint}
        </pre>
      </section>
    </div>
  );
}
