import { useState } from "react";
import { Download, FolderOpen, Save, Trash2 } from "lucide-react";
import type { SessionSnapshot } from "../types";
import {
  computeAttendanceStats,
  generateAttendanceCsv,
  recomputeTimeline,
  triggerFileDownload,
} from "../lib/analytics";

interface SessionsViewProps {
  currentSession: SessionSnapshot;
  savedSessions: SessionSnapshot[];
  onUpdateSessionMeta: (title: string, courseCode: string, notes: string) => void;
  onSaveSnapshot: () => void;
  onLoadSnapshot: (id: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onClearAllData: () => void;
}

export function SessionsView({
  currentSession,
  savedSessions,
  onUpdateSessionMeta,
  onSaveSnapshot,
  onLoadSnapshot,
  onDeleteSnapshot,
  onClearAllData,
}: SessionsViewProps) {
  const [saveNotice, setSaveNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSave = () => {
    onSaveSnapshot();
    setSaveNotice(true);
    window.setTimeout(() => setSaveNotice(false), 2000);
  };

  const handleExportJson = () => {
    const cleanBundle = {
      exportedAt: new Date().toISOString(),
      activeSession: currentSession,
      archivedSessions: savedSessions,
    };
    triggerFileDownload(
      "classpulse-offline-archive.json",
      JSON.stringify(cleanBundle, null, 2),
      "application/json",
    );
  };

  const handleExportCsv = () => {
    triggerFileDownload(
      `${currentSession.courseCode.toLowerCase()}-attendance.csv`,
      generateAttendanceCsv(currentSession),
      "text/csv",
    );
  };

  const getSessionSummary = (s: SessionSnapshot) => {
    const att = computeAttendanceStats(s.students, s.durationMinutes, s.rules);
    const tl = recomputeTimeline(s.timeline, s.weights);
    const avgEng =
      tl.length > 0 ? Math.round(tl.reduce((sum, p) => sum + p.composite, 0) / tl.length) : 0;
    return { att, avgEng };
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium text-[#0F4C81]">
          Module 05 · Offline Persistence · Integrated Analytics · Reporting
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A]">
          Integrated Sessions &amp; Offline Archive
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#475569]">
          Save, reload, and compare classroom session snapshots entirely inside your browser&apos;s
          offline storage. Export clean CSV rosters or full JSON archives anytime.
        </p>
      </header>

      {/* Active Session Metadata & Actions */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <label htmlFor="sess-title" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Session Title
            </label>
            <input
              id="sess-title"
              type="text"
              value={currentSession.title}
              onChange={(e) =>
                onUpdateSessionMeta(
                  e.target.value,
                  currentSession.courseCode,
                  currentSession.notes,
                )
              }
              className="w-full border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="sess-code" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Course Code
            </label>
            <input
              id="sess-code"
              type="text"
              value={currentSession.courseCode}
              onChange={(e) =>
                onUpdateSessionMeta(currentSession.title, e.target.value, currentSession.notes)
              }
              className="w-full border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-12">
            <label htmlFor="sess-notes" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Educator Reflection Notes
            </label>
            <textarea
              id="sess-notes"
              rows={2}
              value={currentSession.notes}
              onChange={(e) =>
                onUpdateSessionMeta(
                  currentSession.title,
                  currentSession.courseCode,
                  e.target.value,
                )
              }
              className="w-full border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 bg-[#0F4C81] px-4 py-2 text-xs font-medium text-[#FFFFFF] hover:bg-[#0C3D68]"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saveNotice ? "Saved Locally" : "Save Snapshot to Archive"}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Attendance CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Full JSON
            </button>
          </div>
          <span className="text-xs text-[#64748B]">
            Stored locally · Syncs anonymized data to Firestore when signed in
          </span>
        </div>
      </section>

      {/* Saved Sessions Comparison Table */}
      <section className="border border-[#E2E8F0] bg-[#FFFFFF]">
        <div className="border-b border-[#E2E8F0] p-5">
          <h2 className="text-lg font-semibold text-[#0F172A]">Offline Session Archive</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Compare historical attendance reliability and engagement scores across saved sessions.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                <th className="px-4 py-2.5 font-medium">Session Title</th>
                <th className="px-4 py-2.5 font-medium">Course</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 text-right font-medium">Attendance</th>
                <th className="px-4 py-2.5 text-right font-medium">Engagement</th>
                <th className="px-4 py-2.5 text-right font-medium">AI Audited</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {savedSessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#64748B]">
                    No archived sessions yet. Save your active session snapshot above to begin
                    building local history.
                  </td>
                </tr>
              ) : (
                savedSessions.map((s) => {
                  const { att, avgEng } = getSessionSummary(s);
                  return (
                    <tr key={s.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-medium text-[#0F172A]">{s.title}</td>
                      <td className="px-4 py-3 font-mono text-[#64748B]">{s.courseCode}</td>
                      <td className="px-4 py-3 font-mono text-[#64748B] tabular-nums">
                        {new Date(s.dateISO).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#0F172A] tabular-nums">
                        {att.attendedRate}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#0F4C81] tabular-nums">
                        {avgEng}
                      </td>
                      <td className="px-4 py-3 text-right text-[#475569]">
                        {s.analysis ? "Yes" : "No"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadSnapshot(s.id)}
                            className="inline-flex items-center gap-1 border border-[#CBD5E1] px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#0F4C81] whitespace-nowrap"
                          >
                            <FolderOpen className="h-3 w-3" aria-hidden="true" />
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSnapshot(s.id)}
                            aria-label={`Delete session ${s.title}`}
                            className="border border-[#E2E8F0] p-1 text-[#64748B] hover:border-[#DC2626] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Privacy Data Reset */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#E2E8F0] bg-[#FFFFFF] p-6">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Local Privacy Data Reset</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Clear all saved sessions, curriculum progress, and local aliases from this browser and
            restore the baseline seminar dataset.
          </p>
        </div>

        {confirmClear ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClearAllData();
                setConfirmClear(false);
              }}
              className="bg-[#DC2626] px-3.5 py-2 text-xs font-medium text-[#FFFFFF] hover:bg-[#B91C1C]"
            >
              Confirm Clear All Data
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="border border-[#CBD5E1] px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="border border-[#CBD5E1] px-3.5 py-2 text-xs font-medium text-[#DC2626] hover:border-[#DC2626] hover:bg-[#DC2626]/5"
          >
            Reset Local Storage
          </button>
        )}
      </section>
    </div>
  );
}
