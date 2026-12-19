# Architectural Decisions Log (DECISIONS.md)

## ADR-001: Web App with Gemini Features vs. Autonomous ADK Agent
- **Decision:** Build TadkaTrack as a mobile-first web app with server-side Gemini extraction endpoints rather than an autonomous multi-step ADK agent.
- **Trade-off:** Slightly less open-ended conversational autonomy, in exchange for deterministic human-in-the-loop confirmation, predictable latency, lower token cost (<$1/mo), and strict compliance with the "never auto-save without confirmation" rule.

## ADR-002: React + Vite + Express (TypeScript) Stack
- **Decision:** Implement the full-stack application in TypeScript (React 19 + Tailwind CSS frontend served by Express with Vite dev middleware, packaged in a single Cloud Run container).
- **Trade-off:** Deviates from Python + FastAPI requested in the initial draft prompt, because the AI Studio Build runtime is natively Node/TypeScript on port 3000—enabling live interactive verification here while keeping Cloud Run deployment identical via Docker.

## ADR-003: Gemini Model Choice (`gemini-4-hydrogen`)
- **Decision:** Standardize on `gemini-4-hydrogen` (Flash-class) in a centralized config file (`src/config/aiConfig.ts` / server config) with `store: false` and strict `response_format` JSON schemas.
- **Trade-off:** Avoids heavier Pro/Carbon reasoning models to keep monthly spend well under the $5 USD cap while handling Hinglish text, audio clips, and bill photos quickly.

## ADR-004: Explicit Recipe Mapping Instead of AI-Guessed Consumption
- **Decision:** Store explicit optional `recipe` mappings per menu item (`quantityPerServing` of each ingredient) and never guess ingredient usage when no recipe exists.
- **Trade-off:** Requires the owner to review or define simple recipes for automatic stock deduction, which guarantees 100% explainable, auditable prep & restock math.

## ADR-005: In-Memory Bill Photo Processing (No Cloud Storage Bucket Required)
- **Decision:** Process uploaded supplier bill images in memory during extraction and persist only the owner-verified structured ledger rows in Firestore.
- **Trade-off:** Raw paper bill images are not archived long-term in Cloud Storage, eliminating GCS storage/egress billing and reducing privacy surface.

## ADR-006: Least-Privilege Service Account & Secret Scoping
- **Decision:** Use a dedicated `tadka-track-run-sa` Cloud Run service account with `roles/logging.logWriter`, `roles/monitoring.metricWriter`, and secret-scoped `roles/secretmanager.secretAccessor` only on `gemini-api-key` (never default compute SA or project-wide Editor/Owner).
- **Trade-off:** Requires explicit per-resource IAM bindings in `infra/setup.sh`, improving security posture.
