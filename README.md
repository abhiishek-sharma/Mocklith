<div align="center">

<img src="apps/web/src/assets/mocklith-mark.png" width="72" alt="Mocklith pillar logo">

# Mocklith

**Practice for the role you want.**

Turn a job description or resume into a written mock interview. Mocklith asks follow-up questions and shows what to practice next. Use your GitHub projects to inform resume edits and export an Overleaf draft in the sb2nov format.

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
- [Find and track job applications](#find-and-track-job-applications)
- [Local development](#quick-start-local-development)
- [Repository structure](#repository-structure)
- [Tests](#running-automated-tests)
- [Documentation](#documentation)
- [License and contributions](#license-and-contributions)

</details>

## Screenshots

![Mocklith homepage with interview and resume entry points and an interactive feedback preview](docs/screenshots/homepage.png)

The homepage shows how an interview goes and lets you switch between example feedback, an interview plan, and a suggested resume edit.

<details>
<summary><b>Interview room</b></summary>

![Mocklith interview room with Quill, a written question about an idempotent payment API, and an answer field](docs/screenshots/interview.png)

Answer in writing and practice follow-up questions with Quill.

</details>

<details>
<summary><b>GitHub-informed resume review</b></summary>

![Mocklith resume review showing imported GitHub evidence, suggested project wording, and the sb2nov export](docs/screenshots/resume-review.png)

Use repository and commit evidence to improve your resume. The review can export an editable LaTeX draft for Overleaf.

</details>

The interview and resume review screenshots use sample data.

## Core Features

- **Job Description & Candidate Profile Analysis**: Paste text or upload PDF, DOCX, or TXT files; distinguishes explicit requirements from AI inferences and confirmed candidate facts from inferences.
- **Resume Interviews**: Choose **Resume** in **New Interview** and paste or upload a resume. The interview plan and adaptive questions use your stated projects, experience, and skills.
- **GitHub Resume Review**: Import a GitHub profile, download its repository and commit history as JSON, and generate suggested edits with a downloadable sb2nov LaTeX draft.
- **Adaptive One-Question-at-a-Time Interview Engine**: Plans multi-stage interviews across Technical, Coding, System Design, Behavioral, Managerial, HR, Scenario, Domain, and Mixed formats; tracks competency coverage, asks contextual follow-ups, adjusts difficulty, and prevents premature completion.
- **Text Interview Room**: Quill, Mocklith’s 3D interviewer, waves hello, takes notes, and nods at the end. All questions and answers are written.
- **Bring Your Own AI Key (BYOK)**: Supports OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, Together AI, DeepSeek, Mistral, Ollama, and custom OpenAI-compatible endpoints with automatic model selection, retry/backoff, error classification, and candidate-controlled fallback.
- **Isolated Coding Environment**: Monaco Editor for Python, JavaScript, TypeScript, Java, C++, and Go wired to the sandboxed `services/code-runner` service.
- **Evaluation & Deterministic Exports**: Competency-anchored scoring, question-level breakdowns with ideal answers, hiring readiness bands (`Strong Hire`, `Hire`, `Borderline`, `Not Recommended`), and deterministic PDF, JSON (`1.0.0`), and Markdown transcript exports.
- **Local-First Persistence & Recovery**: IndexedDB storage (`dexie`) with autosave, pause/resume, interrupted session recovery, optional history toggle, full JSON backup (secrets redacted) that another browser can import, and one-click local wipe.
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
Download the `.tgz` file from the [latest GitHub release](https://github.com/abhiishek-sharma/Mocklith/releases/latest), then run these commands from the download directory. The same commands update an older version.

```bash
npm install -g ./mocklith-*.tgz
mocklith setup
mocklith start
```

To build the same tarball from source, clone this repository and run `npm pack` from its root.

Open http://127.0.0.1:3100 and configure a model in **AI Providers**. Setup downloads dependencies and builds the app in `~/.mocklith` (under your user profile on Windows). Set `MOCKLITH_PYTHON` to select a specific Python interpreter or `MOCKLITH_DATA_DIR` to choose the install and data directory. The launcher runs the web and API services. Code execution requires the separate sandbox service described below.

## Start a practice interview

The homepage includes interactive examples of interview feedback, a practice plan, and a resume edit. Drag across each 3D model for a full turn, or focus it and use the arrow keys. Select a part or a detail to highlight it.

In **New Interview**, choose **Job description** or **Resume**, then paste your text or upload a PDF, DOCX, or TXT file. Review the analysis, choose an interview type, and generate a plan. Select **Begin Interview** and type your answer to each question. **Skip question** or a standalone **I don’t know** moves the interview forward and records the gap for practice. Quill remains beside the transcript, follows your device’s reduced-motion setting, and uses a still illustration when WebGL is unavailable.

Use **Save resume** or **Save job description** to reuse the source later on the same browser. Job descriptions are also saved after analysis when local history is enabled. Choose a saved document and press the bin to delete it from this browser. Saved resumes can be loaded from New Interview, Resume Review, and Learn. If you saved the original file, you can also load it as your application resume in Jobs.

## Learn

Open **Learn** and choose the job you want. You get a plan of short lessons from basic to advanced, and Quill climbs a step as you finish each level. The curriculum covers programming languages, coding tools, frameworks, databases, DevOps, computer science and interview skills. Every lesson explains one idea, shows code where it helps, and ends with a question that interviewers ask. Write your answer, then compare it with the model answer or have your AI provider grade it. Lessons that you mark come back under **See again**.

**DSA problems** has practice problems on the common interview patterns. Fill in one function in Python, JavaScript, TypeScript, Java, C++ or Go and run the tests. Hints and a worked solution are there when you need them. Code runs in the code runner described below. Without it, Python and JavaScript run in your browser. Python is downloaded the first time.

**Plan from your resume** adds the subjects that your resume names. The matching happens in your browser. Progress stays in your browser too, and is part of the backup in Settings. Only **Grade my answer** uses AI: it sends the lesson and your answer to your AI provider and grades the answer against the lesson.

Under a lesson you can choose which model grades answers. If you already have a Groq key saved, you can select **Qwen 3.8 27B** for grading only. To run locally, install a model such as `qwen3.5:4b` in Ollama and add an **Ollama (Local)** configuration in AI Providers. Set `MOCKLITH_COACH_LOCAL_MODEL` in the API environment to use an installed Ollama model by default. The API looks for Ollama at `127.0.0.1:11434`.

### Add to the curriculum

Lessons and problems are Markdown files in `apps/api/app/curriculum/tracks` and `apps/api/app/curriculum/problems`. To add a subject, copy a file and keep its headings. The API tests check the format and run the solution of every problem.

## Review a resume with GitHub

1. Open **Resume Review**, enter a GitHub username or profile URL, and select **Import GitHub**. The app remembers the username locally. An optional personal access token belonging to that account can include private owned repositories that the token can read. For a fine-grained token, grant read access to the selected repositories' **Contents** and **Metadata**.
2. Select **Export GitHub JSON** to download profile data, owned repository metadata, branch heads, and published commits GitHub attributes to the account. Commits reachable from multiple branches are deduplicated within each repository. The import covers owned repositories visible to the request. Contributions to repositories owned by other accounts, local commits, and unreachable history are outside that scope. GitHub rate limits or the import limits (1,000 requests, 50,000 commits, or three minutes) can produce a partial export, which the app labels.
3. Upload or paste your resume and select **Review Resume**. The AI sees the resume and a short summary of up to ten repositories, which may be private if you imported them. GitHub tokens and the full history are kept out of the AI request. **Download sb2nov LaTeX** provides `main.tex`. Upload it to Overleaf and select **XeLaTeX**. The draft uses the [RenderCV sb2nov layout](https://www.overleaf.com/latex/templates/rendercv-sb2nov-theme/gdspgtsnfncm).

## Find and track job applications

Open **Jobs** from the homepage or **Job Dashboard** from the sidebar to browse
live openings without uploading a resume. The dashboard opens with listings
from employer career sites powered by Greenhouse, Ashby, Lever, Workable, and
SmartRecruiters. The employer list includes AI teams such as Sarvam AI,
Anthropic, Scale AI, Cohere, LangChain, and Baseten, along with India listings
from Freshworks, Eurofins, and Version 1. Disable
**Employer career sites only** to include [Arbeitnow](https://www.arbeitnow.com/),
[Jobicy](https://jobicy.com/), [Himalayas](https://himalayas.app/),
[Remote OK](https://www.remoteok.com/faq), [We Work Remotely](https://weworkremotely.com/remote-job-rss-feed),
[Working Nomads](https://www.workingnomads.com/), [Remotive](https://github.com/remotive-com/remote-jobs-api),
and [Youth4work](https://mcp.youth4work.com/docs) for India searches.
New searches include these public portals by default. Add cities,
countries, or **Remote** in priority order. Set the country you work from, which
defaults to India. **UK remote** requires a UK listing with evidence that remote
work is allowed from your country. The same format works with other countries.
Upload a resume to filter and rank by the roles and skills found in it. Use
role keywords, experience, work mode, posting date, and a target annual salary
to narrow the matches. Select **Employer career sites only** to search the
connected employer boards directly. The posting-date filter requires a published date.
A listing that matches several places appears under the first match.

Choose **AI & FDE jobs in India** to search for applied AI, forward-deployed,
model evaluation, and AI solutions roles in India or open to remote workers in
India. The preset searches employer sites and job portals together. You can
change the country or disable the applied AI filter to search other roles.
Use **All jobs in India** to start a fresh India search without resume or
specialty filters. The first search includes enabled portal feeds. The
**Search on** row opens Naukri, Indeed, Instahyre, or LinkedIn directly and
works without configuring a provider.

To bring LinkedIn listings into Mocklith, set `SERPAPI_API_KEY` in the server
environment or `apps/web/.env.local`, restart the server, and enable
**Include LinkedIn jobs** with employer-only mode off. LinkedIn results come
through SerpApi and open on LinkedIn. Mocklith refreshes each LinkedIn query at
most hourly during active browsing or on your scheduled job watch. It searches
the past week across up to three selected markets. Uncached requests use your
SerpApi quota. LinkedIn's search result cards may omit experience, salary, and
remote eligibility, which Mocklith leaves unspecified in that case.
To check with the browser closed, choose **Every 5 minutes** in **Job watch**
while the Mocklith server stays running. The watch uses each provider's
refresh interval for upstream calls.

**Browse jobs** checks for updates every 20 seconds while the tab is visible.
Employer feeds are checked on this cycle. Arbeitnow, Remote OK, We Work Remotely,
Working Nomads, and Youth4work refresh every five minutes. Remotive refreshes
every six hours under its API guidance. The other enabled portals refresh
hourly. A successful fetch replaces that source's results so listings that
disappear from its feed drop out of Browse and Job watch. If a feed fails,
Mocklith can briefly reuse its last successful results while it retries.
Tracking records in Saved jobs and Applications remain available.

Use the Google Jobs links for wider web discovery. To bring Google Jobs results
into Mocklith itself, set `SERPAPI_API_KEY` in the environment before starting
Mocklith, or in `apps/web/.env.local` in a source checkout, and restart the server.
The integration sends job search terms and location to SerpApi. Keep the key
server-side and check your provider quota before enabling the background watch.

Optional wider coverage uses keys set in the same server environment.
`JOOBLE_INDIA_API_KEY` connects [Jooble India](https://in.jooble.org/api/about).
`JSEARCH_API_KEY` connects [JSearch](https://www.openwebninja.com/api/jsearch/docs).
For India, Mocklith requests publisher-specific results for Naukri, Indeed,
and Instahyre, and LinkedIn when the dedicated connector is inactive. These
queries cover listings that the provider indexes. Each query uses the account's
quota, and direct portal search is available alongside the results.

In **Job watch**, choose **Start watch** to keep looking in the background with your current
filters and resume match profile. Update the watch after replacing your resume.
The watch stores discovered leads on disk and works while the
Mocklith server runs and the machine is awake. It checks again when the server
returns after a missed interval. The browser can be closed. Each browser has its own watch, and one that nobody opens for
30 days ends. **New in last check**
shows the matches added by the latest successful scan.

Open **Job details and resume fit** to see the available description and compare
its recognized keywords with your resume. Choose **Save job description for
practice** to load it later from the saved descriptions on the interview setup
page. Use **Open application** to apply at the source. Jobs you bookmark appear
in **Saved jobs** until you mark them as submitted or update their status, then
they appear in **Applications** with any recruiter feedback. To remove a
bookmark, use **Remove** beside it in **Saved jobs**. Mocklith keeps the
resume file and tracker on your device.

## Host it for a class

Start the stack with `docker compose up --build` after setting these in `.env`, with the address your students will open in place of `mocklith.example.edu`:

```bash
NEXT_PUBLIC_API_URL=http://mocklith.example.edu:8100
API_CORS_ORIGINS=http://mocklith.example.edu:3100
ADMIN_PASSWORD=...          # choose your own
ADMIN_SESSION_SECRET=...    # a long random string
```

The admin page stays closed until you set your own `ADMIN_PASSWORD`. Each student adds their own AI provider, and their interviews stay in their own browser. Once `API_CORS_ORIGINS` holds an address other than your own computer, Mocklith connects only to AI services on the public internet. To let students use one on your network, such as a shared Ollama server, set `ALLOWED_PRIVATE_AI_HOSTS=ollama.example.lan:11434`. See [the code runner's settings](docs/code-runner-sandbox.md#many-candidates-at-once) for coding rounds with a large group.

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
