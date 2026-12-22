import { ArrowRight, Check, Lock } from "lucide-react";
import type { CurriculumProgress, SessionSnapshot, ViewKey } from "../types";
import { CURRICULUM_OBJECTIVES } from "../lib/curriculumData";
import { computeAttendanceStats, recomputeTimeline } from "../lib/analytics";
import { EngagementChart } from "./EngagementChart";

interface OverviewViewProps {
  session: SessionSnapshot;
  progress: CurriculumProgress;
  onNavigate: (view: ViewKey) => void;
  onToggleObjective: (key: Exclude<ViewKey, "overview">) => void;
}

export function OverviewView({
  session,
  progress,
  onNavigate,
  onToggleObjective,
}: OverviewViewProps) {
  const attendance = computeAttendanceStats(
    session.students,
    session.durationMinutes,
    session.rules,
  );
  const timeline = recomputeTimeline(session.timeline, session.weights);
  const meanComposite =
    timeline.length > 0
      ? Math.round(timeline.reduce((acc, pt) => acc + pt.composite, 0) / timeline.length)
      : 0;
  const completedCount = Object.values(progress).filter(Boolean).length;

  return (
    <div className="space-y-8">
      {/* Split Hero: Editorial Lead + Classroom Photograph */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between border border-[#E2E8F0] bg-[#FFFFFF] p-7 lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-[#0F4C81]">
              Offline Classroom Intelligence · Privacy-Preserving Workstation
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#0F172A] sm:text-4xl">
              Automated attendance and engagement reasoning without biometric surveillance.
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#475569]">
              ClassPulse AI processes visual presence and acoustic energy strictly on your device.
              Follow the five-module curriculum below to calibrate attendance thresholds, inspect
              engagement fluctuations, audit AI teaching insights, and archive anonymized sessions
              locally.
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("foundations")}
              className="inline-flex items-center gap-2 bg-[#0F4C81] px-4 py-2.5 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#0C3D68] whitespace-nowrap shrink-0"
            >
              Start Module 01
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("attendance")}
              className="inline-flex items-center gap-2 border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              Open Attendance Tracker
            </button>
          </div>
        </div>

        <div className="relative min-h-[260px] overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0] lg:col-span-5">
          <img
            src="/src/assets/images/classroom_overview_hero_1797948637099.jpg"
            alt="University seminar room with students collaborating around oak tables in daylight"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-5 text-[#FFFFFF]">
            <p className="font-mono text-xs text-[#E2E8F0] tabular-nums">
              {session.courseCode} · {session.durationMinutes} min session · {attendance.enrolledCount} seats tracked
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#FFFFFF]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Frames and audio buffers stay local; only aggregate counts leave the browser.
            </p>
          </div>
        </div>
      </section>

      {/* 4-Column Session KPI Row (Full-Width, Single Elevation, Zero Pills) */}
      <section className="grid grid-cols-2 border border-[#E2E8F0] bg-[#FFFFFF] lg:grid-cols-4 lg:divide-x divide-[#E2E8F0]">
        <div className="border-b border-r border-[#E2E8F0] p-5 lg:border-b-0 lg:border-r-0">
          <p className="text-xs font-medium text-[#64748B]">Attendance Rate</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {attendance.attendedRate}%
          </p>
          <p className="mt-1 text-xs text-[#475569] tabular-nums">
            {attendance.presentCount} present · {attendance.lateCount} late · {attendance.partialCount} partial
          </p>
        </div>

        <div className="border-b border-[#E2E8F0] p-5 lg:border-b-0">
          <p className="text-xs font-medium text-[#64748B]">Mean Presence Duration</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {attendance.meanPresencePercent}%
          </p>
          <p className="mt-1 text-xs text-[#475569] tabular-nums">
            Dwell rule ≥ {session.rules.dwellThresholdPercent}% of {session.durationMinutes}m
          </p>
        </div>

        <div className="border-r border-[#E2E8F0] p-5 lg:border-r-0">
          <p className="text-xs font-medium text-[#64748B]">Composite Engagement</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {meanComposite}
          </p>
          <p className="mt-1 text-xs text-[#475569] tabular-nums">
            Scale 0–100 · {timeline.length} timed windows
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Speech / Silence Ratio</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {session.audio.speechRatioPercent}/{session.audio.silenceRatioPercent}
          </p>
          <p className="mt-1 text-xs text-[#475569] tabular-nums">
            {session.audio.turnTakingCount} speaker turns · Curriculum {completedCount}/5
          </p>
        </div>
      </section>

      {/* Live Engagement Preview */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Active Session Trajectory
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              {session.title} — hover any window to inspect visual, acoustic, and composite scores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("engagement")}
            className="text-sm font-medium text-[#0F4C81] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Inspect audio & phases
          </button>
        </div>
        <EngagementChart timeline={timeline} height={240} />
      </section>

      {/* 5-Module Curriculum Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Five-Module Curriculum Roadmap
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Progress step by step through each objective. Completion updates automatically as you
              work through each lab, or toggle any module manually.
            </p>
          </div>
          <span className="font-mono text-xs text-[#475569] tabular-nums">
            {completedCount} of 5 completed
          </span>
        </div>

        <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] bg-[#FFFFFF]">
          {CURRICULUM_OBJECTIVES.map((obj) => {
            const done = progress[obj.key];
            return (
              <div
                key={obj.key}
                className="flex flex-col gap-4 p-5 transition-colors hover:bg-[#F8FAFC] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleObjective(obj.key)}
                    aria-label={
                      done
                        ? `Mark module ${obj.number} incomplete`
                        : `Mark module ${obj.number} complete`
                    }
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-mono transition-colors ${
                      done
                        ? "border-[#059669] bg-[#059669] text-[#FFFFFF]"
                        : "border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:border-[#0F4C81]"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : obj.number}
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="text-base font-semibold text-[#0F172A]">
                        0{obj.number}. {obj.title}
                      </h3>
                      <span className="text-xs text-[#64748B]">
                        {done ? "· Completed" : "· In curriculum"}
                      </span>
                    </div>
                    <p className="mt-1 max-w-2xl text-sm text-[#475569]">{obj.description}</p>
                    <p className="mt-2 text-xs text-[#64748B]">
                      {obj.skills.join(" · ")}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(obj.key)}
                  className="inline-flex items-center gap-1.5 self-start border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0F4C81] hover:text-[#0F4C81] whitespace-nowrap shrink-0 sm:self-center"
                >
                  Open Module
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
