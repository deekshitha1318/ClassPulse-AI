import type {
  AttendanceRules,
  AttendanceStatus,
  SessionSnapshot,
  SignalWeights,
  StudentRecord,
  TimelinePoint,
} from "../types";

export function normalizeWeights(weights: SignalWeights): SignalWeights {
  const sum = weights.visual + weights.audio + weights.interaction;
  if (sum <= 0.0001) {
    return { visual: 0.45, audio: 0.35, interaction: 0.2 };
  }
  return {
    visual: weights.visual / sum,
    audio: weights.audio / sum,
    interaction: weights.interaction / sum,
  };
}

export function computeComposite(
  visual: number,
  audio: number,
  interaction: number,
  weights: SignalWeights,
): number {
  const w = normalizeWeights(weights);
  return Math.round(
    Math.min(100, Math.max(0, visual * w.visual + audio * w.audio + interaction * w.interaction)),
  );
}

export function recomputeTimeline(timeline: TimelinePoint[], weights: SignalWeights): TimelinePoint[] {
  return timeline.map((pt) => ({
    ...pt,
    composite: computeComposite(pt.visual, pt.audio, pt.interaction, weights),
  }));
}

export function classifyAttendance(
  student: StudentRecord,
  durationMinutes: number,
  rules: AttendanceRules,
): AttendanceStatus {
  if (student.arrivalMinute === null || student.detectedMinutes <= 0) {
    return "Absent";
  }

  // Brief camera occlusions under tolerance are credited back as uninterrupted presence
  const dropoutCreditMinutes =
    student.dropoutSeconds <= rules.dropoutToleranceSeconds
      ? Math.min(student.dropoutSeconds / 60, 2)
      : 0;
  const effectiveMinutes = Math.min(durationMinutes, student.detectedMinutes + dropoutCreditMinutes);
  const presencePct = (effectiveMinutes / durationMinutes) * 100;

  if (presencePct < rules.dwellThresholdPercent) {
    return presencePct >= 25 ? "Partial" : "Absent";
  }
  if (student.arrivalMinute > rules.lateGraceMinutes) {
    return "Late";
  }
  return "Present";
}

export function computeAttendanceStats(
  students: StudentRecord[],
  durationMinutes: number,
  rules: AttendanceRules,
) {
  let presentCount = 0;
  let lateCount = 0;
  let partialCount = 0;
  let absentCount = 0;
  let totalPct = 0;

  const classified = students.map((student) => {
    const status = classifyAttendance(student, durationMinutes, rules);
    if (status === "Present") presentCount += 1;
    else if (status === "Late") lateCount += 1;
    else if (status === "Partial") partialCount += 1;
    else absentCount += 1;

    const pct = Math.min(100, Math.round((student.detectedMinutes / durationMinutes) * 100));
    totalPct += pct;
    return { student, status, presencePercent: pct };
  });

  const enrolledCount = students.length;
  const meanPresencePercent = enrolledCount > 0 ? Math.round(totalPct / enrolledCount) : 0;
  const attendedRate =
    enrolledCount > 0 ? Math.round(((presentCount + lateCount) / enrolledCount) * 100) : 0;

  return {
    classified,
    enrolledCount,
    presentCount,
    lateCount,
    partialCount,
    absentCount,
    meanPresencePercent,
    attendedRate,
  };
}

export function buildAnonymizedPayload(session: SessionSnapshot) {
  const attendance = computeAttendanceStats(
    session.students,
    session.durationMinutes,
    session.rules,
  );
  const timeline = recomputeTimeline(session.timeline, session.weights);
  const w = normalizeWeights(session.weights);

  return {
    sessionTitle: session.title,
    durationMinutes: session.durationMinutes,
    attendance: {
      enrolledCount: attendance.enrolledCount,
      presentCount: attendance.presentCount,
      lateCount: attendance.lateCount,
      partialCount: attendance.partialCount,
      absentCount: attendance.absentCount,
      meanPresencePercent: attendance.meanPresencePercent,
      dwellThresholdPercent: session.rules.dwellThresholdPercent,
    },
    audio: {
      speechRatioPercent: session.audio.speechRatioPercent,
      silenceRatioPercent: session.audio.silenceRatioPercent,
      turnTakingCount: session.audio.turnTakingCount,
      meanAcousticEnergy: session.audio.meanAcousticEnergy,
    },
    weights: {
      visual: Number(w.visual.toFixed(2)),
      audio: Number(w.audio.toFixed(2)),
      interaction: Number(w.interaction.toFixed(2)),
    },
    timeline: timeline.map((pt) => ({
      label: pt.label,
      phase: pt.phase,
      visual: pt.visual,
      audio: pt.audio,
      interaction: pt.interaction,
      composite: pt.composite,
    })),
  };
}

export function generateAttendanceCsv(session: SessionSnapshot): string {
  const stats = computeAttendanceStats(session.students, session.durationMinutes, session.rules);
  const headers = [
    "AnonymousID",
    "SeatZone",
    "Status",
    "ArrivalMinute",
    "DepartureMinute",
    "DetectedMinutes",
    "PresencePercent",
    "DropoutSeconds",
    "ConfidencePercent",
    "AttentionIndex",
  ];
  const rows = stats.classified.map(({ student, status, presencePercent }) => [
    student.id,
    student.seatZone,
    status,
    student.arrivalMinute ?? "N/A",
    student.departureMinute ?? "N/A",
    student.detectedMinutes.toFixed(1),
    presencePercent,
    student.dropoutSeconds,
    student.confidence,
    student.attentionIndex,
  ]);
  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

export function generatePythonBlueprint(session: SessionSnapshot): string {
  const w = normalizeWeights(session.weights);
  return `# ClassPulse AI — Privacy-Preserving Edge & Vertex AI Pipeline
# Generated from current workstation parameters (no PII retained)

import numpy as np
import cv2
import librosa
from google import genai

WEIGHT_VISUAL = ${w.visual.toFixed(2)}
WEIGHT_AUDIO = ${w.audio.toFixed(2)}
WEIGHT_INTERACTION = ${w.interaction.toFixed(2)}
DWELL_THRESHOLD_PCT = ${session.rules.dwellThresholdPercent}
LATE_GRACE_MIN = ${session.rules.lateGraceMinutes}
DROPOUT_TOLERANCE_SEC = ${session.rules.dropoutToleranceSeconds}

def extract_local_visual_metrics(frame_bgr):
    """Run on-device face/zone presence counting only. Discard frame immediately."""
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
    detector = cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    )
    boxes = detector.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5)
    presence_count = len(boxes)
    # Never persist frame_bgr, cropped faces, or facial embeddings
    return {"presence_count": int(presence_count)}

def extract_local_audio_metrics(pcm_samples, sample_rate=16000):
    """Compute acoustic energy & speech activity locally. Discard waveform."""
    rms = float(np.sqrt(np.mean(np.square(pcm_samples))))
    intervals = librosa.effects.split(pcm_samples, top_db=28)
    speech_frames = sum((end - start) for start, end in intervals)
    speech_ratio = round((speech_frames / max(1, len(pcm_samples))) * 100, 1)
    turn_changes = max(0, len(intervals) - 1)
    return {
        "energy": round(min(100.0, rms * 260.0), 1),
        "speech_ratio_pct": speech_ratio,
        "turn_taking": int(turn_changes),
    }

def compute_multimodal_score(visual_score, audio_score, interaction_score):
    return round(
        WEIGHT_VISUAL * visual_score
        + WEIGHT_AUDIO * audio_score
        + WEIGHT_INTERACTION * interaction_score,
        1,
    )

def request_teaching_insights(anonymized_summary_json: str):
    """Send strictly aggregate numeric JSON to Gemini via google-genai SDK."""
    client = genai.Client()  # Uses server-side GEMINI_API_KEY or Vertex AI credentials
    interaction = client.interactions.create(
        model="gemini-helium",
        input=f"Analyze these anonymized classroom metrics:\\n{anonymized_summary_json}",
        store=False,
    )
    return interaction.output_text
`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
