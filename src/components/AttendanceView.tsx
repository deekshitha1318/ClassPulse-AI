import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Download,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
} from "lucide-react";
import type {
  AttendanceRules,
  AttendanceStatus,
  SessionSnapshot,
  StudentRecord,
} from "../types";
import {
  buildAnonymizedPayload,
  computeAttendanceStats,
  generateAttendanceCsv,
  triggerFileDownload,
} from "../lib/analytics";

interface AttendanceViewProps {
  session: SessionSnapshot;
  onUpdateRules: (rules: AttendanceRules) => void;
  onUpdateStudents: (students: StudentRecord[]) => void;
  onMarkComplete: () => void;
}

const STATUS_FILTERS: Array<"All" | AttendanceStatus> = [
  "All",
  "Present",
  "Late",
  "Partial",
  "Absent",
];

export function AttendanceView({
  session,
  onUpdateRules,
  onUpdateStudents,
  onMarkComplete,
}: AttendanceViewProps) {
  const [monitorMode, setMonitorMode] = useState<"simulated" | "camera">("simulated");
  const [isTracking, setIsTracking] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraMotionScore, setCameraMotionScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | AttendanceStatus>("All");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");

  // Prompt Engineering & NLP Lab state (Objective 2 targeted skills)
  const [systemPrompt, setSystemPrompt] = useState(
    "You are an academic attendance auditor. Only reference anonymized counts and percentages. Never invent student names.",
  );
  const [userPrompt, setUserPrompt] = useState(
    "Write a concise 3-sentence reliability summary of this session's attendance. Flag whether the current dwell threshold is appropriate given late arrivals and partial departures.",
  );
  const [labOutput, setLabOutput] = useState<string | null>(null);
  const [labError, setLabError] = useState<string | null>(null);
  const [labLoading, setLabLoading] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stats = computeAttendanceStats(
    session.students,
    session.durationMinutes,
    session.rules,
  );
  const classifiedRef = useRef(stats.classified);
  useEffect(() => {
    classifiedRef.current = stats.classified;
  }, [stats.classified]);

  // Stop camera stream cleanly on unmount or mode change
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Live simulation tick increments active students' detected duration gently
  useEffect(() => {
    if (!isTracking || monitorMode !== "simulated") return;
    const timer = window.setInterval(() => {
      onUpdateStudents(
        session.students.map((s) => {
          if (!s.activeNow) return s;
          const nextMin = Math.min(session.durationMinutes, Number((s.detectedMinutes + 0.1).toFixed(1)));
          const jitter = Math.round((Math.random() - 0.5) * 2);
          return {
            ...s,
            detectedMinutes: nextMin,
            attentionIndex: Math.min(99, Math.max(40, s.attentionIndex + jitter)),
          };
        }),
      );
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isTracking, monitorMode, session.students, session.durationMinutes, onUpdateStudents]);

  // Draw anonymous classroom zone monitor canvas (simulated or on-device motion density)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastMotionUpdate = 0;
    const offscreen = document.createElement("canvas");
    offscreen.width = 160;
    offscreen.height = 90;
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true });

    const renderFrame = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (monitorMode === "camera" && videoRef.current && videoRef.current.readyState >= 2) {
        // Compute local grayscale frame difference inside 4x3 seat grid; never transmit frames
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(0, 0, w, h);

        if (offCtx) {
          offCtx.drawImage(videoRef.current, 0, 0, offscreen.width, offscreen.height);
          const frame = offCtx.getImageData(0, 0, offscreen.width, offscreen.height).data;
          let changed = 0;
          if (prevFrameRef.current) {
            for (let i = 0; i < frame.length; i += 16) {
              const lumaA = frame[i] * 0.299 + frame[i + 1] * 0.587 + frame[i + 2] * 0.114;
              const lumaB =
                prevFrameRef.current[i] * 0.299 +
                prevFrameRef.current[i + 1] * 0.587 +
                prevFrameRef.current[i + 2] * 0.114;
              if (Math.abs(lumaA - lumaB) > 18) changed += 1;
            }
            const pct = Math.min(100, Math.round((changed / (frame.length / 16)) * 180));
            if (time - lastMotionUpdate > 350) {
              lastMotionUpdate = time;
              setCameraMotionScore(pct);
            }
          }
          prevFrameRef.current = new Uint8ClampedArray(frame);

          // Render pixelated privacy-masked luminance grid instead of raw face video
          const cellW = w / 16;
          const cellH = h / 9;
          for (let gy = 0; gy < 9; gy += 1) {
            for (let gx = 0; gx < 16; gx += 1) {
              const sx = Math.floor((gx + 0.5) * (offscreen.width / 16));
              const sy = Math.floor((gy + 0.5) * (offscreen.height / 9));
              const idx = (sy * offscreen.width + sx) * 4;
              const luma = Math.round(frame[idx] * 0.299 + frame[idx + 1] * 0.587 + frame[idx + 2] * 0.114);
              ctx.fillStyle = `rgb(${Math.round(luma * 0.4)}, ${Math.round(luma * 0.58)}, ${Math.round(
                luma * 0.78,
              )})`;
              ctx.fillRect(gx * cellW + 1, gy * cellH + 1, cellW - 2, cellH - 2);
            }
          }
        }

        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.font = "12px 'IBM Plex Mono', monospace";
        ctx.fillText("PRIVACY-MASKED LOCAL GRID · RAW VIDEO DISCARDED", 14, 24);
      } else {
        // Crisp 4x3 architectural classroom seating schematic
        ctx.fillStyle = "#F1F5F9";
        ctx.fillRect(0, 0, w, h);

        // Front lectern band
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(24, 14, w - 48, 22);
        ctx.fillStyle = "#475569";
        ctx.font = "500 10px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("INSTRUCTOR / BOARD ZONE", w / 2, 29);

        const cols = 4;
        const rows = 3;
        const padX = 24;
        const startY = 50;
        const gapX = 12;
        const gapY = 12;
        const cellW = (w - padX * 2 - gapX * (cols - 1)) / cols;
        const cellH = (h - startY - 18 - gapY * (rows - 1)) / rows;

        classifiedRef.current.forEach(({ student, status }, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const x = padX + col * (cellW + gapX);
          const y = startY + row * (cellH + gapY);

          const isActive = student.activeNow;
          const pulse = isTracking && isActive ? Math.sin(time * 0.004 + idx) * 2.5 : 0;

          ctx.fillStyle = isActive ? "#FFFFFF" : "#F8FAFC";
          ctx.strokeStyle =
            status === "Present"
              ? "#0F4C81"
              : status === "Late"
                ? "#D97706"
                : status === "Partial"
                  ? "#0284C7"
                  : "#CBD5E1";
          ctx.lineWidth = isActive ? 1.5 : 1;
          ctx.fillRect(x, y, cellW, cellH);
          ctx.strokeRect(x, y, cellW, cellH);

          // Anonymous head-zone silhouette bounding box
          const cx = x + cellW * 0.28;
          const cy = y + cellH * 0.5 + pulse * 0.4;
          const box = 16;
          ctx.strokeStyle = isActive ? "#059669" : "#94A3B8";
          ctx.lineWidth = 1.25;
          if (isActive) {
            ctx.strokeRect(cx - box / 2, cy - box / 2, box, box);
            ctx.fillStyle = "#0F4C81";
            ctx.beginPath();
            ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
            ctx.fill();
            // Gaze vector indicator pointing toward instructor board
            ctx.beginPath();
            ctx.moveTo(cx, cy - 3.5);
            ctx.lineTo(cx + Math.sin(time * 0.002 + idx) * 3, cy - 11);
            ctx.stroke();
          } else {
            ctx.setLineDash([3, 2]);
            ctx.strokeRect(cx - box / 2, cy - box / 2, box, box);
            ctx.setLineDash([]);
          }

          ctx.textAlign = "left";
          ctx.fillStyle = "#0F172A";
          ctx.font = "600 11px 'IBM Plex Mono', monospace";
          ctx.fillText(student.id, x + cellW * 0.5, y + cellH * 0.42);
          ctx.fillStyle = "#64748B";
          ctx.font = "10px 'DM Sans', sans-serif";
          ctx.fillText(
            `${student.seatZone} · ${status}`,
            x + cellW * 0.5,
            y + cellH * 0.68,
          );
        });
      }

      if (isTracking || monitorMode === "camera") {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [monitorMode, isTracking, session.rules, session.students]);

  const startLocalCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not available in this browser environment.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setMonitorMode("camera");
      setIsTracking(true);
      onMarkComplete();
    } catch {
      setCameraError(
        "Camera permission was declined or no camera was detected. Continue with the interactive 12-seat classroom simulator.",
      );
      setMonitorMode("simulated");
    }
  };

  const stopLocalCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    prevFrameRef.current = null;
    setMonitorMode("simulated");
    setIsTracking(false);
    setCameraMotionScore(0);
  };

  const toggleStudentActive = (id: string) => {
    onUpdateStudents(
      session.students.map((s) => {
        if (s.id !== id) return s;
        const nextActive = !s.activeNow;
        return {
          ...s,
          activeNow: nextActive,
          arrivalMinute: nextActive && s.arrivalMinute === null ? 5 : s.arrivalMinute,
          detectedMinutes:
            nextActive && s.detectedMinutes === 0 ? 12 : s.detectedMinutes,
          confidence: nextActive && s.confidence === 0 ? 90 : s.confidence,
        };
      }),
    );
    onMarkComplete();
  };

  const handleSaveAlias = (id: string) => {
    onUpdateStudents(
      session.students.map((s) =>
        s.id === id ? { ...s, localAlias: aliasDraft.trim() || `Seat ${s.seatZone}` } : s,
      ),
    );
    setEditingId(null);
  };

  const handleExportCsv = () => {
    const csv = generateAttendanceCsv(session);
    triggerFileDownload(`${session.courseCode.toLowerCase()}-attendance.csv`, csv, "text/csv");
    onMarkComplete();
  };

  const handleRunPromptLab = async () => {
    setLabLoading(true);
    setLabError(null);
    try {
      const response = await fetch("/api/agent/prompt-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemPrompt,
          userPrompt,
          telemetry: buildAnonymizedPayload(session),
        }),
      });
      const data = (await response.json()) as { output?: string; error?: string };
      if (!response.ok) {
        setLabError(data.error ?? "Failed to run prompt summary.");
      } else {
        setLabOutput(data.output ?? "");
        onMarkComplete();
      }
    } catch (err) {
      setLabError(err instanceof Error ? err.message : "Network error while calling prompt lab.");
    } finally {
      setLabLoading(false);
    }
  };

  const filteredRows = stats.classified.filter(({ student, status }) => {
    if (statusFilter !== "All" && status !== statusFilter) return false;
    if (searchQuery.trim() === "") return true;
    const q = searchQuery.toLowerCase();
    return (
      student.id.toLowerCase().includes(q) ||
      student.seatZone.toLowerCase().includes(q) ||
      student.localAlias.toLowerCase().includes(q)
    );
  });

  const statusTextColor = (status: AttendanceStatus) => {
    if (status === "Present") return "text-[#059669]";
    if (status === "Late") return "text-[#D97706]";
    if (status === "Partial") return "text-[#0284C7]";
    return "text-[#DC2626]";
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium text-[#0F4C81]">
          Module 02 · Prompt Engineering · Natural Language Processing · Critical Thinking
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
          Automated Attendance Tracking
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#475569]">
          Track anonymized presence zones on-device, calibrate dwell-duration thresholds to see
          classifications update instantly, and test structured NLP attendance summary prompts.
        </p>
      </header>

      {/* Monitor Stage + Presence-Duration Logic Deck */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col border border-[#E2E8F0] bg-[#FFFFFF] p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {monitorMode === "camera"
                  ? "On-Device Privacy-Masked Camera Grid"
                  : "Anonymous Classroom Presence Grid"}
              </h2>
              <p className="text-xs text-[#64748B] tabular-nums">
                {monitorMode === "camera"
                  ? `Local motion density: ${cameraMotionScore}% · Raw video never leaves device`
                  : `${session.students.filter((s) => s.activeNow).length} of ${
                      session.students.length
                    } seats currently detected`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {monitorMode === "simulated" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTracking((v) => !v);
                      onMarkComplete();
                    }}
                    className="inline-flex items-center gap-1.5 bg-[#0F4C81] px-3 py-1.5 text-xs font-medium text-[#FFFFFF] hover:bg-[#0C3D68] whitespace-nowrap"
                  >
                    {isTracking ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause Scan
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Scan
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={startLocalCamera}
                    className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Use Local Camera
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={stopLocalCamera}
                  className="inline-flex items-center gap-1.5 border border-[#DC2626] px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/5 whitespace-nowrap"
                >
                  <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Stop Camera
                </button>
              )}
            </div>
          </div>

          {cameraError && (
            <p className="mb-3 border border-[#D97706]/40 bg-[#D97706]/8 px-3 py-2 text-xs text-[#92400E]">
              {cameraError}
            </p>
          )}

          {/* Hidden raw video element decoded locally only */}
          <video ref={videoRef} muted playsInline className="hidden" aria-hidden="true" />

          <canvas
            ref={canvasRef}
            width={680}
            height={330}
            className="h-auto w-full border border-[#E2E8F0] bg-[#F1F5F9]"
          />

          <p className="mt-2.5 text-xs text-[#64748B]">
            Click any student row&apos;s presence toggle below to simulate arrivals, departures, or
            brief occlusions.
          </p>
        </div>

        <div className="flex flex-col justify-between border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Presence-Duration Logic</h2>
            <p className="mt-1 text-xs text-[#475569]">
              Changes instantly reclassify every row in the attendance roster.
            </p>

            <div className="mt-5 space-y-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <label htmlFor="rule-dwell" className="font-medium text-[#0F172A]">
                    Minimum Dwell Threshold
                  </label>
                  <span className="font-mono text-xs text-[#0F4C81] tabular-nums">
                    {session.rules.dwellThresholdPercent}%
                  </span>
                </div>
                <input
                  id="rule-dwell"
                  type="range"
                  min={30}
                  max={95}
                  step={5}
                  value={session.rules.dwellThresholdPercent}
                  onChange={(e) => {
                    onUpdateRules({
                      ...session.rules,
                      dwellThresholdPercent: Number(e.target.value),
                    });
                    onMarkComplete();
                  }}
                  className="w-full"
                />
                <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                  Requires at least{" "}
                  {((session.rules.dwellThresholdPercent / 100) * session.durationMinutes).toFixed(1)}{" "}
                  minutes present to count as Present/Late.
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <label htmlFor="rule-late" className="font-medium text-[#0F172A]">
                    Late Arrival Grace Window
                  </label>
                  <span className="font-mono text-xs text-[#D97706] tabular-nums">
                    {session.rules.lateGraceMinutes} min
                  </span>
                </div>
                <input
                  id="rule-late"
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={session.rules.lateGraceMinutes}
                  onChange={(e) => {
                    onUpdateRules({
                      ...session.rules,
                      lateGraceMinutes: Number(e.target.value),
                    });
                    onMarkComplete();
                  }}
                  className="w-full"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <label htmlFor="rule-dropout" className="font-medium text-[#0F172A]">
                    Occlusion Dropout Tolerance
                  </label>
                  <span className="font-mono text-xs text-[#0284C7] tabular-nums">
                    {session.rules.dropoutToleranceSeconds} sec
                  </span>
                </div>
                <input
                  id="rule-dropout"
                  type="range"
                  min={15}
                  max={180}
                  step={15}
                  value={session.rules.dropoutToleranceSeconds}
                  onChange={(e) => {
                    onUpdateRules({
                      ...session.rules,
                      dropoutToleranceSeconds: Number(e.target.value),
                    });
                    onMarkComplete();
                  }}
                  className="w-full"
                />
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Brief detection gaps shorter than this window are credited back so students are
                  not penalized for turning away.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-2 border-t border-[#E2E8F0] pt-4 text-center">
            <div>
              <p className="font-mono text-lg font-semibold text-[#059669] tabular-nums">
                {stats.presentCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Present</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#D97706] tabular-nums">
                {stats.lateCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Late</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#0284C7] tabular-nums">
                {stats.partialCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Partial</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-[#DC2626] tabular-nums">
                {stats.absentCount}
              </p>
              <p className="text-[11px] text-[#64748B]">Absent</p>
            </div>
          </div>
        </div>
      </section>

      {/* High-Density Attendance Roster */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID or seat..."
                className="w-44 border border-[#CBD5E1] bg-[#FFFFFF] py-1.5 pl-8 pr-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C81] focus:outline-none"
              />
            </div>
            <div className="flex items-center border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    statusFilter === st
                      ? "bg-[#FFFFFF] text-[#0F172A] shadow-xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateRules({
                  dwellThresholdPercent: 60,
                  lateGraceMinutes: 10,
                  dropoutToleranceSeconds: 90,
                })
              }
              className="inline-flex items-center gap-1 border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Rules
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 border border-[#0F4C81] px-3 py-1.5 text-xs font-medium text-[#0F4C81] hover:bg-[#0F4C81]/5 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <th className="px-4 py-2.5 font-medium">Anonymous ID</th>
                <th className="px-4 py-2.5 font-medium">Local Alias (On-Device)</th>
                <th className="px-4 py-2.5 font-medium">Seat</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Arrival</th>
                <th className="px-4 py-2.5 text-right font-medium">Detected</th>
                <th className="px-4 py-2.5 text-right font-medium">Presence</th>
                <th className="px-4 py-2.5 text-right font-medium">Dropout</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-[#64748B]">
                    No students match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ student, status, presencePercent }) => (
                  <tr key={student.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-2.5 font-mono font-medium text-[#0F172A]">
                      {student.id}
                    </td>
                    <td className="px-4 py-2.5 text-[#475569]">
                      {editingId === student.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={aliasDraft}
                            onChange={(e) => setAliasDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveAlias(student.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="w-28 border border-[#0F4C81] px-2 py-0.5 text-xs text-[#0F172A]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveAlias(student.id)}
                            className="font-medium text-[#0F4C81]"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(student.id);
                            setAliasDraft(student.localAlias);
                          }}
                          className="text-left hover:text-[#0F4C81] hover:underline"
                        >
                          {student.localAlias}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#64748B]">{student.seatZone}</td>
                    <td className={`px-4 py-2.5 font-medium ${statusTextColor(status)}`}>
                      {status}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#475569] tabular-nums">
                      {student.arrivalMinute === null ? "—" : `${student.arrivalMinute}m`}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#475569] tabular-nums">
                      {student.detectedMinutes.toFixed(1)}m
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium text-[#0F172A] tabular-nums">
                      {presencePercent}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#64748B] tabular-nums">
                      {student.dropoutSeconds}s
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleStudentActive(student.id)}
                        className="border border-[#CBD5E1] px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:border-[#0F4C81] whitespace-nowrap"
                      >
                        {student.activeNow ? "Mark Left" : "Mark Active"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Prompt Engineering & NLP Summary Lab */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Prompt Engineering Lab · Attendance Summary
        </h2>
        <p className="mt-1 text-sm text-[#475569]">
          Edit the system guardrails and instruction prompt below. Only anonymized aggregate counts
          are sent to the server-side reasoning model.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="sys-prompt" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              System Instruction (Privacy Guardrails)
            </label>
            <textarea
              id="sys-prompt"
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full border border-[#CBD5E1] bg-[#FFFFFF] p-3 font-mono text-xs text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="usr-prompt" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Task Prompt (Evaluation Goal)
            </label>
            <textarea
              id="usr-prompt"
              rows={3}
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              className="w-full border border-[#CBD5E1] bg-[#FFFFFF] p-3 font-mono text-xs text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={labLoading}
            onClick={handleRunPromptLab}
            className="inline-flex items-center gap-1.5 bg-[#0F4C81] px-4 py-2 text-xs font-medium text-[#FFFFFF] hover:bg-[#0C3D68] disabled:bg-[#94A3B8]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {labLoading ? "Running Prompt..." : "Run Summary Prompt"}
          </button>
          <span className="text-xs text-[#64748B]">
            Sends {stats.enrolledCount} aggregate seats · 0 local aliases transmitted
          </span>
        </div>

        {labError && (
          <div className="mt-4 border border-[#DC2626]/40 bg-[#DC2626]/5 p-3 text-xs text-[#991B1B]">
            {labError}
          </div>
        )}
        {labOutput && (
          <div className="mt-4 border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="mb-1.5 text-xs font-medium text-[#0F4C81]">Model Response</p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#0F172A]">{labOutput}</p>
          </div>
        )}
      </section>
    </div>
  );
}
