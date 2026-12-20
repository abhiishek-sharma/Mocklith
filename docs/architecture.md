# Mocklith Architecture

## Modular Monolith Design

Mocklith separates responsibilities cleanly without premature microservice sprawl:

1. **Frontend (`apps/web`)**:
   - Next.js App Router + React + TypeScript + Tailwind CSS.
   - Local-first IndexedDB persistence (`dexie`) for candidate profiles, provider configs, active sessions, reports, and optional history.
   - Zustand for UI/session state and Zod for client-side schema validation.
   - Monaco Editor (`@monaco-editor/react`) for executable coding questions.

2. **Backend API (`apps/api`)**:
   - FastAPI modular monolith organized into domain packages:
     - `providers`: Unified adapter interface, capability detection, connection testing, automatic model selection, retry/backoff, and error classification.
     - `documents`: Safe upload validation (size, type) and text extraction for PDF, DOCX, TXT.
     - `analysis`: JD analysis and candidate profile extraction separating explicit facts from inferences.
     - `interview`: Interview planning engine + stateful adaptive interview orchestrator + competency coverage tracker.
     - `evaluation`: Competency-anchored scoring, question-level analysis, hiring recommendation, and deterministic report export validation.
     - `admin`: Environment-protected operational analytics & health monitoring (zero candidate transcript/secret retention).

3. **Isolated Code Runner (`services/code-runner`)**:
   - Dedicated execution boundary so untrusted candidate code never runs inside the main API process.
   - Enforces process isolation, temporary directory confinement, stripped environment variables, CPU/memory/timeout/output caps, and automatic cleanup.
   - Containerized via `docker-compose.yml` on an internal network with `network_mode` isolation, `cap_drop: ALL`, `no-new-privileges`, `read_only: true`, and `pids_limit`.
