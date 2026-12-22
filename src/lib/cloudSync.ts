import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { CurriculumProgress, SessionSnapshot, StudentRecord } from "../types";
import { db, handleFirestoreError, OperationType } from "./firebase";

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 128) || "session-1";
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

// Strip local student aliases before persisting to Firestore so zero personal names leave the device
function anonymizeStudentsForCloud(students: StudentRecord[]) {
  return students.slice(0, 60).map((s) => ({
    id: sanitizeId(s.id),
    seatZone: String(s.seatZone).slice(0, 12),
    localAlias: `Seat ${String(s.seatZone).slice(0, 12)}`,
    arrivalMinute: s.arrivalMinute,
    departureMinute: s.departureMinute,
    detectedMinutes: Number(clamp(s.detectedMinutes, 0, 240).toFixed(1)),
    dropoutSeconds: Math.round(clamp(s.dropoutSeconds, 0, 3600)),
    confidence: Math.round(clamp(s.confidence, 0, 100)),
    attentionIndex: Math.round(clamp(s.attentionIndex, 0, 100)),
    activeNow: Boolean(s.activeNow),
  }));
}

export async function loadCloudCurriculum(uid: string): Promise<{
  progress: CurriculumProgress | null;
  quizScore: number | null;
}> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return { progress: null, quizScore: null };
    const data = snap.data() as {
      progress?: CurriculumProgress;
      quizScore?: number;
    };
    return {
      progress: data.progress ?? null,
      quizScore:
        typeof data.quizScore === "number" && data.quizScore >= 0 ? data.quizScore : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudCurriculum(
  uid: string,
  progress: CurriculumProgress,
  quizScore: number | null,
): Promise<void> {
  const path = `users/${uid}`;
  const docRef = doc(db, "users", uid);
  const clampedScore =
    quizScore === null ? -1 : Math.round(clamp(quizScore, 0, 3));

  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ownerId: uid,
        progress: {
          foundations: Boolean(progress.foundations),
          attendance: Boolean(progress.attendance),
          engagement: Boolean(progress.engagement),
          insights: Boolean(progress.insights),
          sessions: Boolean(progress.sessions),
        },
        quizScore: clampedScore,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        progress: {
          foundations: Boolean(progress.foundations),
          attendance: Boolean(progress.attendance),
          engagement: Boolean(progress.engagement),
          insights: Boolean(progress.insights),
          sessions: Boolean(progress.sessions),
        },
        quizScore: clampedScore,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudSessions(uid: string): Promise<SessionSnapshot[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, "users", uid, "sessions"),
      where("ownerId", "==", uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          title: String(data.title ?? "Untitled Session"),
          courseCode: String(data.courseCode ?? "CS-204"),
          dateISO: String(data.dateISO ?? new Date().toISOString()),
          durationMinutes: Number(data.durationMinutes ?? 50),
          weights: (data.weights as SessionSnapshot["weights"]) ?? {
            visual: 0.45,
            audio: 0.35,
            interaction: 0.2,
          },
          rules: (data.rules as SessionSnapshot["rules"]) ?? {
            dwellThresholdPercent: 60,
            lateGraceMinutes: 10,
            dropoutToleranceSeconds: 90,
          },
          students: Array.isArray(data.students) ? (data.students as StudentRecord[]) : [],
          timeline: Array.isArray(data.timeline)
            ? (data.timeline as SessionSnapshot["timeline"])
            : [],
          audio: (data.audio as SessionSnapshot["audio"]) ?? {
            speechRatioPercent: 0,
            silenceRatioPercent: 100,
            turnTakingCount: 0,
            meanAcousticEnergy: 0,
            sourceMode: "simulated",
          },
          analysis: (data.analysis as SessionSnapshot["analysis"]) ?? null,
          evaluations: (data.evaluations as SessionSnapshot["evaluations"]) ?? {},
          notes: String(data.notes ?? ""),
        };
      })
      .sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudSession(
  uid: string,
  session: SessionSnapshot,
): Promise<void> {
  const cleanId = sanitizeId(session.id);
  const path = `users/${uid}/sessions/${cleanId}`;
  const docRef = doc(db, "users", uid, "sessions", cleanId);

  const payload = {
    ownerId: uid,
    title: (session.title.trim() || "Classroom Session").slice(0, 120),
    courseCode: (session.courseCode.trim() || "CS-204").slice(0, 24),
    dateISO: String(session.dateISO).slice(0, 40),
    durationMinutes: clamp(session.durationMinutes, 1, 240),
    notes: String(session.notes ?? "").slice(0, 1000),
    weights: {
      visual: clamp(session.weights.visual, 0, 1),
      audio: clamp(session.weights.audio, 0, 1),
      interaction: clamp(session.weights.interaction, 0, 1),
    },
    rules: {
      dwellThresholdPercent: clamp(session.rules.dwellThresholdPercent, 10, 100),
      lateGraceMinutes: clamp(session.rules.lateGraceMinutes, 0, 60),
      dropoutToleranceSeconds: clamp(session.rules.dropoutToleranceSeconds, 0, 600),
    },
    audio: {
      speechRatioPercent: clamp(session.audio.speechRatioPercent, 0, 100),
      silenceRatioPercent: clamp(session.audio.silenceRatioPercent, 0, 100),
      turnTakingCount: clamp(session.audio.turnTakingCount, 0, 5000),
      meanAcousticEnergy: clamp(session.audio.meanAcousticEnergy, 0, 100),
      sourceMode: session.audio.sourceMode === "microphone" ? "microphone" : "simulated",
    },
    students: anonymizeStudentsForCloud(session.students),
    timeline: session.timeline.slice(0, 48),
    analysis: session.analysis ?? null,
    evaluations: session.evaluations ?? {},
  };

  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _ignore, ...updateFields } = payload;
      await updateDoc(docRef, {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudSession(uid: string, sessionId: string): Promise<void> {
  const cleanId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${cleanId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "sessions", cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
