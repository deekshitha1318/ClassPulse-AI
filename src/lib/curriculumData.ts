import type { ConceptQuestion, CurriculumObjective, SessionSnapshot } from "../types";
import { recomputeTimeline } from "./analytics";

export const CURRICULUM_OBJECTIVES: CurriculumObjective[] = [
  {
    number: 1,
    key: "foundations",
    title: "Understand Multimodal AI Concepts",
    shortTitle: "01. Multimodal Lab",
    description:
      "Explore how computer vision, acoustic processing, and agent-based reasoning combine without retaining raw student media.",
    skills: ["Generative AI", "Large Language Models (LLMs)", "AI Solution Design", "Problem Solving"],
  },
  {
    number: 2,
    key: "attendance",
    title: "Implement Automated Attendance Tracking",
    shortTitle: "02. Attendance",
    description:
      "Configure on-device presence-duration thresholds, dropout tolerance, and structured NLP summary prompts.",
    skills: ["Prompt Engineering", "Natural Language Processing (NLP)", "Critical Thinking"],
  },
  {
    number: 3,
    key: "engagement",
    title: "Analyze Classroom Engagement Patterns",
    shortTitle: "03. Engagement",
    description:
      "Inspect live or recorded acoustic activity, visual attention curves, phase shifts, and Python/Vertex AI pipelines.",
    skills: ["Google Cloud Platform (GCP)", "Vertex AI", "Cloud Computing", "Python Programming"],
  },
  {
    number: 4,
    key: "insights",
    title: "Evaluate AI-Generated Teaching Insights",
    shortTitle: "04. Insights & Ethics",
    description:
      "Generate evidence-backed teaching suggestions via the reasoning agent and audit relevance, bias, and privacy.",
    skills: ["AI Ethics and Governance", "Critical Thinking", "Communication"],
  },
  {
    number: 5,
    key: "sessions",
    title: "Develop an Integrated Classroom System",
    shortTitle: "05. Sessions & Export",
    description:
      "Manage offline session snapshots, compare historical trends, and export anonymized CSV, JSON, and pipeline artifacts.",
    skills: ["Offline Persistence", "Analytics Integration", "Reporting"],
  },
];

export const CONCEPT_QUIZ: ConceptQuestion[] = [
  {
    id: "q1",
    prompt:
      "Why does ClassPulse AI discard camera frames and raw audio buffers immediately after extracting local numeric counts?",
    options: [
      "To increase cloud storage costs across multiple availability zones",
      "To preserve student privacy while keeping downstream LLM reasoning grounded in anonymized metrics",
      "Because large language models cannot accept structured JSON payloads",
      "To permanently prevent educators from viewing attendance percentages",
    ],
    correctIndex: 1,
    explanation:
      "Edge-only feature extraction removes biometric identifiers before any aggregate data reaches the reasoning agent.",
  },
  {
    id: "q2",
    prompt:
      "If a lecture has steady visual presence (82%) but very low acoustic energy (18%) and near-zero turn-taking, what is the strongest multimodal signal?",
    options: [
      "The room is likely empty and everyone left early",
      "Passive listening or note-taking is occurring without interactive dialogue",
      "Microphone clipping is guaranteeing high student comprehension",
      "The attendance dwell threshold must be lowered to 10%",
    ],
    correctIndex: 1,
    explanation:
      "Fusing visual and acoustic streams prevents misreading quiet attention as disengagement—or equating loudness with focus.",
  },
  {
    id: "q3",
    prompt:
      "Which safeguard belongs inside the agent-based reasoning step to reduce hallucination and over-reliance?",
    options: [
      "Allowing the model to assign permanent student personality scores",
      "Hiding the input telemetry so instructors only read the summary",
      "Requiring timestamped numeric evidence plus human-in-the-loop rubric review",
      "Using a higher weight for unverified anecdotal prompts",
    ],
    correctIndex: 2,
    explanation:
      "Tying every insight to a specific time window and metric lets instructors verify accuracy and flag bias before acting.",
  },
];

export function createInitialSession(): SessionSnapshot {
  const weights = { visual: 0.45, audio: 0.35, interaction: 0.2 };
  const rawTimeline = [
    { minute: 0, label: "00–05m", phase: "Opening" as const, visual: 76, audio: 54, interaction: 48, composite: 0, speechRatio: 62, turnTaking: 5 },
    { minute: 5, label: "05–10m", phase: "Lecture" as const, visual: 84, audio: 68, interaction: 56, composite: 0, speechRatio: 74, turnTaking: 4 },
    { minute: 10, label: "10–15m", phase: "Lecture" as const, visual: 81, audio: 61, interaction: 44, composite: 0, speechRatio: 79, turnTaking: 3 },
    { minute: 15, label: "15–20m", phase: "Lecture" as const, visual: 67, audio: 49, interaction: 34, composite: 0, speechRatio: 84, turnTaking: 1 },
    { minute: 20, label: "20–25m", phase: "Lecture" as const, visual: 56, audio: 38, interaction: 26, composite: 0, speechRatio: 88, turnTaking: 1 },
    { minute: 25, label: "25–30m", phase: "Q&A" as const, visual: 79, audio: 74, interaction: 82, composite: 0, speechRatio: 64, turnTaking: 11 },
    { minute: 30, label: "30–35m", phase: "Group Lab" as const, visual: 88, audio: 82, interaction: 91, composite: 0, speechRatio: 71, turnTaking: 15 },
    { minute: 35, label: "35–40m", phase: "Group Lab" as const, visual: 86, audio: 78, interaction: 88, composite: 0, speechRatio: 69, turnTaking: 14 },
    { minute: 40, label: "40–45m", phase: "Q&A" as const, visual: 75, audio: 69, interaction: 73, composite: 0, speechRatio: 58, turnTaking: 9 },
    { minute: 45, label: "45–50m", phase: "Wrap-Up" as const, visual: 70, audio: 57, interaction: 59, composite: 0, speechRatio: 63, turnTaking: 6 },
  ];

  return {
    id: "sess-cs204-w06",
    title: "CS-204 · Multimodal Systems Seminar (Week 6)",
    courseCode: "CS-204",
    dateISO: "2026-12-22T09:00:00Z",
    durationMinutes: 50,
    weights,
    rules: {
      dwellThresholdPercent: 60,
      lateGraceMinutes: 10,
      dropoutToleranceSeconds: 90,
    },
    students: [
      { id: "STU-01", seatZone: "A1", localAlias: "Seat A1", arrivalMinute: 0, departureMinute: 50, detectedMinutes: 48.5, dropoutSeconds: 28, confidence: 96, attentionIndex: 87, activeNow: true },
      { id: "STU-02", seatZone: "A2", localAlias: "Seat A2", arrivalMinute: 1, departureMinute: 50, detectedMinutes: 47.2, dropoutSeconds: 45, confidence: 94, attentionIndex: 82, activeNow: true },
      { id: "STU-03", seatZone: "A3", localAlias: "Seat A3", arrivalMinute: 14, departureMinute: 50, detectedMinutes: 35.1, dropoutSeconds: 32, confidence: 92, attentionIndex: 74, activeNow: true },
      { id: "STU-04", seatZone: "A4", localAlias: "Seat A4", arrivalMinute: 0, departureMinute: 49, detectedMinutes: 46.8, dropoutSeconds: 51, confidence: 95, attentionIndex: 91, activeNow: true },
      { id: "STU-05", seatZone: "B1", localAlias: "Seat B1", arrivalMinute: 3, departureMinute: 50, detectedMinutes: 45.0, dropoutSeconds: 64, confidence: 91, attentionIndex: 79, activeNow: true },
      { id: "STU-06", seatZone: "B2", localAlias: "Seat B2", arrivalMinute: 2, departureMinute: 26, detectedMinutes: 23.4, dropoutSeconds: 18, confidence: 89, attentionIndex: 63, activeNow: false },
      { id: "STU-07", seatZone: "B3", localAlias: "Seat B3", arrivalMinute: 0, departureMinute: 50, detectedMinutes: 49.0, dropoutSeconds: 14, confidence: 97, attentionIndex: 85, activeNow: true },
      { id: "STU-08", seatZone: "B4", localAlias: "Seat B4", arrivalMinute: 12, departureMinute: 50, detectedMinutes: 36.2, dropoutSeconds: 70, confidence: 88, attentionIndex: 68, activeNow: true },
      { id: "STU-09", seatZone: "C1", localAlias: "Seat C1", arrivalMinute: null, departureMinute: null, detectedMinutes: 0, dropoutSeconds: 0, confidence: 0, attentionIndex: 0, activeNow: false },
      { id: "STU-10", seatZone: "C2", localAlias: "Seat C2", arrivalMinute: 4, departureMinute: 50, detectedMinutes: 43.9, dropoutSeconds: 112, confidence: 84, attentionIndex: 77, activeNow: true },
      { id: "STU-11", seatZone: "C3", localAlias: "Seat C3", arrivalMinute: 0, departureMinute: 50, detectedMinutes: 47.6, dropoutSeconds: 36, confidence: 93, attentionIndex: 84, activeNow: true },
      { id: "STU-12", seatZone: "C4", localAlias: "Seat C4", arrivalMinute: 5, departureMinute: 33, detectedMinutes: 27.1, dropoutSeconds: 22, confidence: 90, attentionIndex: 66, activeNow: false },
    ],
    timeline: recomputeTimeline(rawTimeline, weights),
    audio: {
      speechRatioPercent: 71,
      silenceRatioPercent: 29,
      turnTakingCount: 69,
      meanAcousticEnergy: 64,
      sourceMode: "simulated",
    },
    analysis: null,
    evaluations: {},
    notes:
      "Notice the attention dip between 15m and 25m during uninterrupted slides, followed by a sharp rebound once open Q&A and group lab collaboration began at 25m.",
  };
}

export function createArchiveSeedSessions(): SessionSnapshot[] {
  const weights = { visual: 0.45, audio: 0.35, interaction: 0.2 };
  const s1Timeline = recomputeTimeline(
    [
      { minute: 0, label: "00–05m", phase: "Opening", visual: 72, audio: 58, interaction: 51, composite: 0, speechRatio: 64, turnTaking: 4 },
      { minute: 5, label: "05–10m", phase: "Lecture", visual: 78, audio: 62, interaction: 49, composite: 0, speechRatio: 72, turnTaking: 3 },
      { minute: 10, label: "10–15m", phase: "Lecture", visual: 74, audio: 57, interaction: 42, composite: 0, speechRatio: 77, turnTaking: 2 },
      { minute: 15, label: "15–20m", phase: "Q&A", visual: 81, audio: 71, interaction: 76, composite: 0, speechRatio: 66, turnTaking: 10 },
      { minute: 20, label: "20–25m", phase: "Group Lab", visual: 85, audio: 79, interaction: 87, composite: 0, speechRatio: 73, turnTaking: 13 },
      { minute: 25, label: "25–30m", phase: "Wrap-Up", visual: 76, audio: 60, interaction: 61, composite: 0, speechRatio: 61, turnTaking: 6 },
    ],
    weights,
  );

  const baseline = createInitialSession();
  return [
    {
      ...baseline,
      id: "sess-cs204-w05",
      title: "CS-204 · Acoustic Signal Processing Lab (Week 5)",
      dateISO: "2026-12-15T09:00:00Z",
      durationMinutes: 50,
      timeline: s1Timeline,
      audio: {
        speechRatioPercent: 69,
        silenceRatioPercent: 31,
        turnTakingCount: 54,
        meanAcousticEnergy: 61,
        sourceMode: "simulated",
      },
      notes: "Shorter lecture block kept engagement steady above 65 throughout the middle window.",
    },
  ];
}
