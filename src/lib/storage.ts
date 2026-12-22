import type { CurriculumProgress, SessionSnapshot } from "../types";
import { createArchiveSeedSessions, createInitialSession } from "./curriculumData";

const STORAGE_KEYS = {
  currentSession: "classpulse.currentSession.v1",
  savedSessions: "classpulse.savedSessions.v1",
  progress: "classpulse.curriculumProgress.v1",
  quizPassed: "classpulse.quizPassed.v1",
} as const;

export const DEFAULT_PROGRESS: CurriculumProgress = {
  foundations: false,
  attendance: false,
  engagement: false,
  insights: false,
  sessions: false,
};

export function loadCurrentSession(): SessionSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.currentSession);
    if (!raw) return createInitialSession();
    const parsed = JSON.parse(raw) as SessionSnapshot;
    if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.timeline)) {
      return createInitialSession();
    }
    return parsed;
  } catch {
    return createInitialSession();
  }
}

export function saveCurrentSession(session: SessionSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEYS.currentSession, JSON.stringify(session));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function loadSavedSessions(): SessionSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.savedSessions);
    if (!raw) return createArchiveSeedSessions();
    const parsed = JSON.parse(raw) as SessionSnapshot[];
    return Array.isArray(parsed) ? parsed : createArchiveSeedSessions();
  } catch {
    return createArchiveSeedSessions();
  }
}

export function saveSessionsArchive(sessions: SessionSnapshot[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.savedSessions, JSON.stringify(sessions));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function loadProgress(): CurriculumProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.progress);
    if (!raw) return DEFAULT_PROGRESS;
    return { ...DEFAULT_PROGRESS, ...(JSON.parse(raw) as Partial<CurriculumProgress>) };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: CurriculumProgress): void {
  try {
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(progress));
  } catch {
    // Ignore
  }
}

export function loadQuizScore(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.quizPassed);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveQuizScore(score: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.quizPassed, String(score));
  } catch {
    // Ignore
  }
}

export function clearAllLocalData(): void {
  Object.values(STORAGE_KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}
