# ClassPulse AI

**A Privacy-Preserving Multimodal Attendance and Classroom Engagement Intelligence Agent**

**Frontend URLs:**
- **Published / Shared App URL:** https://ais-pre-fy6jv27bxstakvsjqhyi4t-1037944218309.asia-northeast1.run.app _(becomes active after publishing via AI Studio **Publish**)_
- **Development App URL:** https://ais-dev-fy6jv27bxstakvsjqhyi4t-1037944218309.asia-northeast1.run.app _(private workspace preview)_

---

## Overview

ClassPulse AI is an offline-first classroom intelligence workstation that automates attendance tracking and analyzes engagement patterns using on-device computer vision cues, acoustic signal processing, and server-side reasoning—without storing raw video, audio waveforms, or student biometric identifiers.

## Curriculum Modules

1. **Multimodal AI Foundations (`01. Multimodal Lab`)** — Interactive signal-fusion formula sandbox (`E(t) = w_v·V(t) + w_a·A(t) + w_i·I(t)`), privacy boundary inspector comparing transmitted aggregate JSON against discarded biometric fields, and a concept check quiz.
2. **Automated Attendance Tracking (`02. Attendance`)** — Dual-mode anonymous classroom monitor (12-seat interactive simulator or on-device privacy-masked camera motion grid), configurable presence-duration thresholds (dwell %, late grace window, occlusion dropout tolerance), searchable/filterable roster with editable local aliases, CSV export, and a prompt engineering summary lab.
3. **Classroom Engagement Patterns (`03. Engagement`)** — Simulated or live microphone Web Audio API spectrum and waveform analyzer (computing RMS energy, speech/silence ratio, and turn-taking locally), multi-series time-window chart, instructional phase breakdown, and a live-synced Python/Vertex AI pipeline blueprint.
4. **Teaching Insights & AI Ethics Evaluator (`04. Insights & Ethics`)** — Server-side structured reasoning via `/api/agent/analyze` over anonymized aggregate metrics only, algorithmic bias and limitation disclosures, privacy payload audit viewer, and a human-in-the-loop rubric evaluator (Relevance, Consistency, Usefulness, Governance Decision).
5. **Integrated Sessions & Offline Archive (`05. Sessions & Export`)** — Offline `localStorage` session snapshots with optional Firebase Firestore cloud sync after Google Sign-In, historical comparison table, CSV/JSON export, and local privacy data reset.

## Privacy Architecture

- **On-Device Media Processing:** Camera frames and microphone audio buffers are processed locally in the browser and discarded immediately after extracting numeric metrics.
- **No PII in AI Prompts:** Local seat aliases remain in `localStorage` and are stripped before any server-side AI request or Firestore cloud sync.
- **Server-Side API Security:** The Gemini API key is used strictly on the Express backend (`server.ts`) via `process.env.GEMINI_API_KEY` and never exposed to client code.
- **Owner-Isolated Firestore Rules:** Deployed rules in `firestore.rules` enforce verified Google Auth, per-user path ownership (`users/{userId}` and `users/{userId}/sessions/{sessionId}`), field allowlists, size bounds, and server timestamps.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, HTML5 Canvas, Web Audio API, Lucide Icons
- **Backend:** Express (`server.ts`) serving Vite in development, static `dist/` in production, and `/api/agent/*` endpoints via `@google/genai` (Interactions API)
- **Persistence & Auth:** Browser `localStorage` (offline default) + Firebase Authentication (Google Sign-In) & Cloud Firestore

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set your environment variables:
   ```bash
   GEMINI_API_KEY="your-gemini-api-key"
   ```
3. Run the development server (port `3000`):
   ```bash
   npm run dev
   ```
4. Build and lint:
   ```bash
   npm run lint
   npm run build
   ```
5. Start production server:
   ```bash
   npm start
   ```

## Project Structure

- `server.ts` — Express server with privacy-filtered Gemini Interactions API endpoints (`/api/agent/analyze`, `/api/agent/prompt-lab`).
- `src/App.tsx` — Main workspace shell, curriculum navigation, Google Sign-In, and offline/cloud state orchestration.
- `src/components/` — Views for Overview, Modules 01–05, reusable `EngagementChart`, and `ErrorBoundary`.
- `src/lib/` — Multimodal analytics math, curriculum data, `localStorage` persistence, Firebase initialization, and Firestore sync helpers.
- `firebase-blueprint.json` / `firestore.rules` / `security_spec.md` — Data schema blueprint, deployed security rules, and security invariants.

## License

Apache-2.0
