import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeTelemetry(raw: unknown) {
  const src = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const timelineRaw = Array.isArray(src.timeline) ? src.timeline : [];
  const attendanceRaw = typeof src.attendance === "object" && src.attendance !== null ? (src.attendance as Record<string, unknown>) : {};
  const audioRaw = typeof src.audio === "object" && src.audio !== null ? (src.audio as Record<string, unknown>) : {};
  const weightsRaw = typeof src.weights === "object" && src.weights !== null ? (src.weights as Record<string, unknown>) : {};

  // Strictly pick anonymized numeric and phase-label fields only.
  // Raw frames, faces, audio waveforms, and personal names are dropped here.
  return {
    sessionTitle: String(src.sessionTitle ?? "Classroom Session").slice(0, 80),
    durationMinutes: clampNumber(src.durationMinutes, 1, 240, 50),
    enrolledCount: clampNumber(attendanceRaw.enrolledCount, 1, 500, 12),
    presentCount: clampNumber(attendanceRaw.presentCount, 0, 500, 0),
    lateCount: clampNumber(attendanceRaw.lateCount, 0, 500, 0),
    partialCount: clampNumber(attendanceRaw.partialCount, 0, 500, 0),
    absentCount: clampNumber(attendanceRaw.absentCount, 0, 500, 0),
    meanPresencePercent: clampNumber(attendanceRaw.meanPresencePercent, 0, 100, 0),
    dwellThresholdPercent: clampNumber(attendanceRaw.dwellThresholdPercent, 10, 100, 60),
    speechRatioPercent: clampNumber(audioRaw.speechRatioPercent, 0, 100, 0),
    silenceRatioPercent: clampNumber(audioRaw.silenceRatioPercent, 0, 100, 0),
    turnTakingCount: clampNumber(audioRaw.turnTakingCount, 0, 1000, 0),
    meanAcousticEnergy: clampNumber(audioRaw.meanAcousticEnergy, 0, 100, 0),
    weights: {
      visual: clampNumber(weightsRaw.visual, 0, 1, 0.45),
      audio: clampNumber(weightsRaw.audio, 0, 1, 0.35),
      interaction: clampNumber(weightsRaw.interaction, 0, 1, 0.2),
    },
    timeline: timelineRaw.slice(0, 24).map((entry: unknown, idx: number) => {
      const e = typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>) : {};
      return {
        windowLabel: String(e.label ?? `${idx * 5}m`).slice(0, 16),
        phase: String(e.phase ?? "Lecture").slice(0, 24),
        visualScore: clampNumber(e.visual, 0, 100, 0),
        audioScore: clampNumber(e.audio, 0, 100, 0),
        interactionScore: clampNumber(e.interaction, 0, 100, 0),
        compositeScore: clampNumber(e.composite, 0, 100, 0),
      };
    }),
  };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|400/.test(msg)) {
    return {
      status: 400,
      message: "Gemini API key was rejected. Please verify your key in Settings > Secrets.",
    };
  }
  if (/PERMISSION_DENIED|403/.test(msg)) {
    return {
      status: 403,
      message: "Permission denied when calling the Gemini API. Please check your key in Settings > Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429/.test(msg)) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Wait briefly or check your plan in Settings > Secrets.",
    };
  }
  return {
    status: 500,
    message: `Unable to generate AI teaching insights: ${msg}`,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  // Endpoint 1: Structured Teaching Insights & Ethics Disclosures (Objective 4)
  app.post("/api/agent/analyze", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run live teaching insight generation.",
      });
      return;
    }

    const sanitized = sanitizeTelemetry(req.body?.telemetry);
    const focusQuestion = typeof req.body?.focusQuestion === "string"
      ? req.body.focusQuestion.trim().slice(0, 400)
      : "";

    const prompt = [
      "Analyze the following strictly anonymized classroom session telemetry.",
      "Do not invent individual student names or imply raw biometric surveillance.",
      "Reference exact windowLabel timestamps and numeric deltas from the timeline.",
      focusQuestion ? `Educator focus question: ${focusQuestion}` : "",
      "Session telemetry JSON:",
      JSON.stringify(sanitized, null, 2),
    ]
      .filter(Boolean)
      .join("\n\n");

    const schema = {
      type: "object",
      properties: {
        executiveSummary: {
          type: "string",
          description: "2-3 clear sentences summarizing attendance reliability and engagement trajectory with concrete numbers.",
        },
        overallEngagementVerdict: {
          type: "string",
          description: "Short label: Strong Engagement, Balanced with Dips, Needs Re-pacing, or Low Participation.",
        },
        insights: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              timeWindow: { type: "string" },
              signalSource: { type: "string", description: "Visual, Acoustic, Attendance, or Multimodal" },
              observation: { type: "string" },
              recommendation: { type: "string" },
              evidenceMetric: { type: "string" },
              confidence: { type: "string", description: "High, Moderate, or Low" },
            },
            required: ["title", "timeWindow", "signalSource", "observation", "recommendation", "evidenceMetric", "confidence"],
          },
        },
        biasAndLimitations: {
          type: "array",
          items: { type: "string" },
          description: "2-3 concise ethical, acoustic, or algorithmic caveats educators must consider before acting on these metrics.",
        },
        suggestedNextActivity: {
          type: "string",
          description: "One concrete 5-minute pedagogical intervention for the next class meeting.",
        },
      },
      required: ["executiveSummary", "overallEngagementVerdict", "insights", "biasAndLimitations", "suggestedNextActivity"],
    };

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction:
          "You are ClassPulse AI, a privacy-preserving educational analytics reasoning agent. You only inspect anonymized aggregate metrics and help instructors reflect constructively on pacing, interaction balance, and attendance thresholds. Never label, shame, or diagnose individuals. Keep recommendations practical, brief, and grounded strictly in the provided numbers.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: "Gemini returned an empty response. Please try again." });
        return;
      }

      const parsed = JSON.parse(text);
      res.json({
        analysis: parsed,
        sanitizedPayload: sanitized,
        generatedAt: new Date().toISOString(),
        model: "gemini-helium",
      });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Endpoint 2: Prompt Engineering & Attendance Summary Lab (Objective 2)
  app.post("/api/agent/prompt-lab", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run the prompt lab.",
      });
      return;
    }

    const sanitized = sanitizeTelemetry(req.body?.telemetry);
    const systemPrompt = typeof req.body?.systemPrompt === "string"
      ? req.body.systemPrompt.trim().slice(0, 1000)
      : "Summarize classroom attendance clearly for a faculty coordinator using only anonymized counts.";
    const userPrompt = typeof req.body?.userPrompt === "string"
      ? req.body.userPrompt.trim().slice(0, 1000)
      : "Write a 3-sentence attendance reliability summary and flag whether the dwell threshold appears too strict or too lenient.";

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemPrompt,
        input: `${userPrompt}\n\nAnonymized attendance & session summary:\n${JSON.stringify(
          {
            sessionTitle: sanitized.sessionTitle,
            durationMinutes: sanitized.durationMinutes,
            enrolledCount: sanitized.enrolledCount,
            presentCount: sanitized.presentCount,
            lateCount: sanitized.lateCount,
            partialCount: sanitized.partialCount,
            absentCount: sanitized.absentCount,
            meanPresencePercent: sanitized.meanPresencePercent,
            dwellThresholdPercent: sanitized.dwellThresholdPercent,
          },
          null,
          2,
        )}`,
        store: false,
      });

      const output = interaction.output_text?.trim() ?? "";
      if (!output) {
        res.status(502).json({ error: "Gemini returned an empty output. Try adjusting your prompt instructions." });
        return;
      }

      res.json({
        output,
        generatedAt: new Date().toISOString(),
        model: "gemini-helium",
      });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ClassPulse AI running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
