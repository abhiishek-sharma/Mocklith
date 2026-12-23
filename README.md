<div align="center">

<img src="apps/web/src/assets/mocklith-mark.png" width="72" alt="Mocklith pillar logo">

# Mocklith

**Practice for the role you want.**

Turn a job description or résumé into a written mock interview. Mocklith asks follow-up questions and shows what to practice next. Use your GitHub projects to inform résumé edits and export an Overleaf draft in the sb2nov format.

**[Screenshots](#screenshots)** ·
**[Install](#install-from-an-npm-tarball)** ·
**[Local development](#quick-start-local-development)** ·
**[License and contributions](#license-and-contributions)**

![Next.js](https://img.shields.io/badge/Next.js-15-214780)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.11%2B-214780)
[![License](https://img.shields.io/badge/license-source--available-214780)](LICENSE)

</div>

---

<details>
<summary><b>Contents</b></summary>

- [Screenshots](#screenshots)
- [Core features](#core-features)
- [Install from an npm tarball](#install-from-an-npm-tarball)
- [Start a practice interview](#start-a-practice-interview)
- [Review a resume with GitHub](#review-a-resume-with-github)
- [Local development](#quick-start-local-development)
- [Repository structure](#repository-structure)
- [Tests](#running-automated-tests)
- [Documentation](#documentation)
- [License and contributions](#license-and-contributions)

</details>

## Screenshots

![Mocklith homepage with interview and résumé entry points and an interactive feedback preview](docs/screenshots/homepage.png)

The homepage lets you switch between example feedback, an interview plan, and a suggested résumé edit.

<details>
<summary><b>Interview room</b></summary>

![Mocklith interview room with Quill, a written question about an idempotent payment API, and an answer field](docs/screenshots/interview.png)

Answer in writing and practice follow-up questions with Quill.

</details>

<details>
<summary><b>GitHub-informed résumé review</b></summary>

![Mocklith résumé review showing imported GitHub evidence, suggested project wording, and the sb2nov export](docs/screenshots/resume-review.png)

Use repository and commit evidence to improve your résumé. The review can export an editable LaTeX draft for Overleaf.

</details>

The interview and résumé review screenshots use sample data.

## Core Features

- **Job Description & Candidate Profile Analysis**: Paste text or upload PDF, DOCX, or TXT files; distinguishes explicit requirements from AI inferences and confirmed candidate facts from inferences.
- **Resume Interviews**: Choose **Resume** in **New Interview** and paste or upload a resume. The interview plan and adaptive questions use your stated projects, experience, and skills.
- **GitHub Resume Review**: Import a GitHub profile, download its repository and commit history as JSON, and generate suggested edits with a downloadable sb2nov LaTeX draft.
- **Adaptive One-Question-at-a-Time Interview Engine**: Plans multi-stage interviews across Technical, Coding, System Design, Behavioral, Managerial, HR, Scenario, Domain, and Mixed formats; tracks competency coverage, asks contextual follow-ups, adjusts difficulty, and prevents premature completion.
- **Text Interview Room**: Quill, Mocklith’s 3D interviewer, waves hello, takes notes, and nods at the end. All questions and answers are written.
- **Bring Your Own AI Key (BYOK)**: Supports OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, Together AI, DeepSeek, Mistral, Ollama, and custom OpenAI-compatible endpoints with automatic model selection, retry/backoff, error classification, and candidate-controlled fallback.
- **Isolated Coding Environment**: Monaco Editor for Python, JavaScript, TypeScript, Java, C++, and Go wired to the sandboxed `services/code-runner` service.
- **Evaluation & Deterministic Exports**: Competency-anchored scoring, question-level breakdowns with ideal answers, hiring readiness bands (`Strong Hire`, `Hire`, `Borderline`, `Not Recommended`), and deterministic PDF, JSON (`1.0.0`), and Markdown transcript exports.
- **Local-First Persistence & Recovery**: IndexedDB storage (`dexie`) with autosave, pause/resume, interrupted session recovery, optional history toggle, full JSON backup (secrets redacted), and one-click local wipe.
- **Private Admin Dashboard**: Environment-protected login and operational analytics without exposing candidate transcripts, resumes, or API keys.

---

## Repository Structure

```
mocklith/
├── apps/
│   ├── web/              # Next.js 15, React 19, TypeScript, Tailwind CSS, Dexie, Monaco
│   └── api/              # Python FastAPI modular monolith (providers, analysis, engine, eval, admin)
├── services/
│   └── code-runner/      # Isolated sandbox execution service for coding interviews
├── packages/
│   ├── shared-config/    # Canonical AI provider catalog
│   └── shared-types/     # Canonical TypeScript domain & API types
├── docs/                 # Architecture, report schema, sandbox, and security documentation
├── scripts/              # Local dev runner and verification scripts
├── docker-compose.yml    # Full stack (postgres, code-runner, api, web)
├── .env.example          # Environment template
├── LICENSE               # Source-available terms for the current version
├── LICENSE-MIT           # MIT notice for previously licensed material
└── README.md
```

---

## Install from an npm tarball

On macOS, Windows, or Linux, install Node.js 20+ and Python 3.11+ first.
Download `mocklith-0.1.14.tgz` from the [GitHub release](https://github.com/abhiishek-sharma/Mocklith/releases/tag/v0.1.14), then run these commands from the download directory.

```bash
npm install -g ./mocklith-0.1.14.tgz
mocklith setup
mocklith start
```

To build the same tarball from source, clone this repository and run `npm pack` from its root.

Open http://127.0.0.1:3100 and configure a model in **AI Providers**. Setup downloads dependencies and builds the app in `~/.mocklith` (under your user profile on Windows). Set `MOCKLITH_PYTHON` to select a specific Python interpreter or `MOCKLITH_DATA_DIR` to choose the install and data directory. The launcher runs the web and API services. Code execution requires the separate sandbox service described below.

## Start a practice interview

The homepage includes interactive examples of interview feedback, a practice plan, and a resume edit. Drag across each 3D model for a full turn, or focus it and use the arrow keys. Select a part or a detail to highlight it.

In **New Interview**, choose **Job description** or **Resume**, then paste your text or upload a PDF, DOCX, or TXT file. Review the analysis, choose an interview type, and generate a plan. Select **Begin Interview** from Quill’s panel and type your answer to each question. Quill cues your turn with **Over to you**. Move your pointer over Quill and the model follows it. Quill follows your device’s reduced-motion setting and uses a still illustration when WebGL is unavailable.

## Review a resume with GitHub

1. Open **Resume Review**, enter a GitHub username or profile URL, and select **Import GitHub**. The app remembers the username locally. An optional personal access token belonging to that account can include private owned repositories that the token can read. For a fine-grained token, grant read access to the selected repositories' **Contents** and **Metadata**.
2. Select **Export GitHub JSON** to download profile data, owned repository metadata, branch heads, and published commits GitHub attributes to the account. Commits reachable from multiple branches are deduplicated within each repository. The import covers owned repositories visible to the request. Contributions to repositories owned by other accounts, local commits, and unreachable history are outside that scope. GitHub rate limits or the import limits (1,000 requests, 50,000 commits, or three minutes) can produce a partial export, which the app labels.
3. Upload or paste your resume and select **Review Resume**. The AI sees the resume and a short summary of up to ten repositories, which may be private if you imported them. GitHub tokens and the full history are kept out of the AI request. **Download sb2nov LaTeX** provides `main.tex`. Upload it to Overleaf and select **XeLaTeX**. The draft uses the [RenderCV sb2nov layout](https://www.overleaf.com/latex/templates/rendercv-sb2nov-theme/gdspgtsnfncm).

## Host it for a class

Start the stack with `docker compose up --build` after setting these in `.env`, with the address your students will open in place of `mocklith.example.edu`:

```bash
NEXT_PUBLIC_API_URL=http://mocklith.example.edu:8100
API_CORS_ORIGINS=http://mocklith.example.edu:3100
ADMIN_PASSWORD=...          # choose your own
ADMIN_SESSION_SECRET=...    # a long random string
```

Each student adds their own AI provider, and their interviews stay in their own browser. See [the code runner's settings](docs/code-runner-sandbox.md#many-candidates-at-once) for coding rounds with a large group.

## Quick Start (Local Development)

### Prerequisites
- **Node.js** 20+ (tested on v26)
- **Python** 3.11+ and [`uv`](https://docs.astral.sh/uv/) (or `pip`)
- Optional: **Docker & Docker Compose** for containerized PostgreSQL + multi-language code-runner

### 1. Configure Environment
```bash
cp .env.example .env
```
Default local dev ports (`3100` web, `8100` api, `8200` code-runner) are chosen to avoid conflicts with common local tools on port `3000`. Customize `.env` as needed.

### 2. Install Dependencies
```bash
# Backend API
cd apps/api && uv venv .venv && source .venv/bin/activate && uv pip install -e ".[dev]" && cd ../..

# Code Runner
cd services/code-runner && uv venv .venv && source .venv/bin/activate && uv pip install -e ".[dev]" && cd ../..

# Frontend Web
cd apps/web && npm install && cd ../..
```

### 3. Start All Services Locally
```bash
./scripts/dev.sh
```
- Web UI: `http://localhost:3100`
- API Health & Docs: `http://localhost:8100/health` · `http://localhost:8100/docs`
- Code Runner Health: `http://localhost:8200/health`

### Or Start with Docker Compose
```bash
docker compose up --build
```

---

## Running Automated Tests

All automated tests mock external AI APIs and do **not** require live API keys.

```bash
# Run lint, typecheck, and unit/API tests across API, Code Runner, and Web:
./scripts/check.sh

# Run Playwright End-to-End candidate journey test:
cd apps/web && npx playwright test
```

---

## Documentation

- [Architecture & Module Boundaries](docs/architecture.md)
- [JSON Report Schema (`1.0.0`)](docs/report-schema.md)
- [Security & Privacy Architecture](docs/security-and-privacy.md)
- [Isolated Code Runner Sandbox](docs/code-runner-sandbox.md)

## License and contributions

Mocklith is source-available under the [Mocklith Source-Available License](LICENSE).
You can install an official copy for personal, noncommercial use. You can fork
the repository on GitHub, develop and test your changes locally, and send a pull
request to the official project. Separate permission is required for commercial
use, offering Mocklith as a service to others, or publishing a rebranded copy.

Read the contribution terms in [LICENSE](LICENSE) before submitting a pull
request, and identify any third-party material and its license in the PR.

The [original MIT notice](LICENSE-MIT) applies to material previously made
available under MIT, including the releases through `0.1.13`. Third-party
dependencies and assets retain their own license terms.
