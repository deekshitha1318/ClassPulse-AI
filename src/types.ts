export type ViewKey =
  | "overview"
  | "foundations"
  | "attendance"
  | "engagement"
  | "insights"
  | "sessions";

export type AttendanceStatus = "Present" | "Late" | "Partial" | "Absent";

export interface StudentRecord {
  id: string; // Strictly anonymized ID, e.g. STU-01
  seatZone: string; // e.g. A1, B3
  localAlias: string; // Kept strictly in localStorage; never sent to AI endpoints
  arrivalMinute: number | null;
  departureMinute: number | null;
  detectedMinutes: number;
  dropoutSeconds: number;
  confidence: number; // 0..100 local detection confidence
  attentionIndex: number; // 0..100 visual gaze/posture aggregate
  activeNow: boolean;
}

export interface TimelinePoint {
  minute: number;
  label: string;
  phase: "Opening" | "Lecture" | "Q&A" | "Group Lab" | "Wrap-Up";
  visual: number; // 0..100
  audio: number; // 0..100
  interaction: number; // 0..100
  composite: number; // computed from weights
  speechRatio: number; // 0..100
  turnTaking: number; // turns inside 5-min window
}

export interface SignalWeights {
  visual: number; // 0..1
  audio: number; // 0..1
  interaction: number; // 0..1
}

export interface AttendanceRules {
  dwellThresholdPercent: number; // e.g. 60%
  lateGraceMinutes: number; // e.g. 10m
  dropoutToleranceSeconds: number; // e.g. 90s
}

export interface AudioSummary {
  speechRatioPercent: number;
  silenceRatioPercent: number;
  turnTakingCount: number;
  meanAcousticEnergy: number;
  sourceMode: "simulated" | "microphone";
}

export interface AIInsightItem {
  title: string;
  timeWindow: string;
  signalSource: string;
  observation: string;
  recommendation: string;
  evidenceMetric: string;
  confidence: string;
}

export interface AIAnalysisResult {
  executiveSummary: string;
  overallEngagementVerdict: string;
  insights: AIInsightItem[];
  biasAndLimitations: string[];
  suggestedNextActivity: string;
  generatedAt: string;
  model: string;
  sanitizedPayload: Record<string, unknown>;
}

export type DecisionState = "Pending" | "Approved" | "Needs Revision" | "Rejected";

export interface InsightEvaluation {
  relevance: number; // 1..5
  consistency: number; // 1..5
  usefulness: number; // 1..5
  decision: DecisionState;
  note: string;
}

export interface SessionSnapshot {
  id: string;
  title: string;
  courseCode: string;
  dateISO: string;
  durationMinutes: number;
  weights: SignalWeights;
  rules: AttendanceRules;
  students: StudentRecord[];
  timeline: TimelinePoint[];
  audio: AudioSummary;
  analysis: AIAnalysisResult | null;
  evaluations: Record<number, InsightEvaluation>;
  notes: string;
}

export interface CurriculumProgress {
  foundations: boolean;
  attendance: boolean;
  engagement: boolean;
  insights: boolean;
  sessions: boolean;
}

export interface ConceptQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CurriculumObjective {
  number: number;
  key: Exclude<ViewKey, "overview">;
  title: string;
  shortTitle: string;
  description: string;
  skills: string[];
}
