# Security & Privacy Architecture

> **Important Disclosure:** Mocklith implements defense-in-depth controls for local and self-hosted execution, but **no software should be treated as completely secure without an independent security review** tailored to your deployment environment.

## 1. Local-First Candidate Data & Browser Storage Limitations

- Candidate profiles, job description analyses, interview transcripts, and evaluation reports are stored locally in your browser's **IndexedDB** via Dexie (`mocklith_local_db`).
- **No user registration** or mandatory cloud database is required.
- **Browser storage limitations:** Data stored in IndexedDB (including BYOK API keys) is accessible to JavaScript running on the same origin and potentially to browser extensions granted host permissions. For maximum safety:
  - Use provider API keys with strict spending caps and scoped permissions.
  - Avoid running untrusted browser extensions on the Mocklith tab.
  - Use **Settings → Delete All Local Data** on shared or public computers.

## 2. AI API Keys (BYOK) Handling

- Keys are sent per-request over HTTP(S) to `apps/api` solely to proxy the candidate's active model call.
- Keys are **never persisted** in the backend database (`mocklith_ops.db` / PostgreSQL).
- Keys are **masked** in the UI (`sk-1••••cdef`) immediately after saving and are **excluded** from local backup exports, report exports, transcripts, logs, and admin analytics.
- Backend error responses pass through `redact_secrets()` to prevent accidental credential leakage.

## 3. File Upload Validation & Sanitization

- `/api/v1/analysis/extract-document` accepts only `.pdf`, `.docx`, and `.txt` files up to `MAX_UPLOAD_SIZE_MB` (default `5 MB`).
- PDFs are checked for `%PDF-` magic headers; DOCX files are validated as ZIP/OOXML archives; null bytes and control whitespace are stripped before AI analysis. DOCX files that unpack to more than 40 MB are refused.

## 4. Rate Limiting & Backend Protection

- Expensive AI and code-execution endpoints enforce a sliding-window rate limiter per browser tab (`RATE_LIMIT_REQUESTS_PER_MINUTE`, default `60`) and per network address (`RATE_LIMIT_REQUESTS_PER_MINUTE_PER_ADDRESS`, default `3000`). Tabs are told apart by a random ID that is made anew on each page load and never stored.
- Admin analytics endpoints (`/api/v1/admin/analytics`) require a signed timed Bearer token issued by `/api/v1/admin/login` against `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables. Sign-in is limited to 10 tries per minute and address.
- A shared server refuses AI service addresses on private networks, so a visitor can’t use it to reach machines inside yours. It counts as shared once `API_CORS_ORIGINS` holds an address other than `localhost` or `127.0.0.1`. Allow single hosts with `ALLOWED_PRIVATE_AI_HOSTS`.
- Refused requests are answered without repeating their content, which may hold an API key.
- Code execution is isolated in `services/code-runner` and protected by `X-Code-Runner-Token` (`CODE_RUNNER_INTERNAL_TOKEN`).

## 5. Telemetry & Privacy Controls

- Operational telemetry (`POST /api/v1/telemetry/event`) is **opt-in** via `telemetryConsent` in Application Settings (default `false`).
- When enabled, only anonymous operational counters (`event_type`, `provider_id`, `model`, `latency_ms`, `duration_seconds`, `status`, `error_category`) are recorded — **never** candidate resumes, job descriptions, transcripts, answers, or API keys.
