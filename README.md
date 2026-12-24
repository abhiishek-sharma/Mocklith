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

Open **Learn** and choose the job you want. You get a plan of full courses, and Quill climbs a step as you finish each level. The courses cover programming languages, coding tools, frameworks, databases, DevOps, computer science and interview skills.

A course is written like a book. Its chapters go from basic to advanced, and each lesson explains one topic with worked examples, a small exercise with its solution, key points and interview questions. Complete examples in Python, JavaScript, TypeScript, Java, C++ and Go run on the page, and you can edit them. Write your answer to a question, then compare it with the model answer or have your AI provider grade it. Lessons that you mark come back under **See again**. Each course also has a **Revision sheet** with all its key points and questions, which you can print. The search box looks through the text of every lesson.

**DSA problems** has practice problems on the common interview patterns. Fill in one function in Python, JavaScript, TypeScript, Java, C++ or Go and run the tests. Hints and a worked solution are there when you need them. Code runs in the code runner described below. Without it, Python and JavaScript run in your browser. Python is downloaded the first time.

**Plan from your resume** adds the subjects that your resume names. The matching happens in your browser. Progress stays in your browser too, and is part of the backup in Settings. Only **Grade my answer** uses AI: it sends the lesson and your answer to your AI provider and grades the answer against the lesson.

Under a lesson you can choose which model grades answers. If you already have a Groq key saved, you can select **Qwen 3.8 27B** for grading only. To run locally, install a model such as `qwen3.5:4b` in Ollama and add an **Ollama (Local)** configuration in AI Providers. Set `MOCKLITH_COACH_LOCAL_MODEL` in the API environment to use an installed Ollama model by default. The API looks for Ollama at `127.0.0.1:11434`.

### Add to the curriculum

A course is a folder in `apps/api/app/curriculum/tracks`. `course.md` holds its title, group, summary and aliases, which are other names that a resume may use. Every other file is a chapter, in the order of its number, with a `title` and a `level` (`basic`, `intermediate` or `advanced`). `apps/api/app/curriculum/SAMPLE.md` shows everything a chapter can hold. Copy it and keep its headings.

Problems are in `apps/api/app/curriculum/problems`, with one file per topic. The API tests check the format of every course and run the solution of every problem.

## Review a resume with GitHub

1. Open **Resume Review**, enter a GitHub username or profile URL, and select **Import GitHub**. The app remembers the username locally. An optional personal access token belonging to that account can include private owned repositories that the token can read. For a fine-grained token, grant read access to the selected repositories' **Contents** and **Metadata**.
2. Select **Export GitHub JSON** to download profile data, owned repository metadata, branch heads, and published commits GitHub attributes to the account. Commits reachable from multiple branches are deduplicated within each repository. The import covers owned repositories visible to the request. Contributions to repositories owned by other accounts, local commits, and unreachable history are outside that scope. GitHub rate limits or the import limits (1,000 requests, 50,000 commits, or three minutes) can produce a partial export, which the app labels.
3. Upload or paste your resume and select **Review Resume**. The AI sees the resume and a short summary of up to ten repositories, which may be private if you imported them. GitHub tokens and the full history are kept out of the AI request. **Download sb2nov LaTeX** provides `main.tex`. Upload it to Overleaf and select **XeLaTeX**. The draft uses the [RenderCV sb2nov layout](https://www.overleaf.com/latex/templates/rendercv-sb2nov-theme/gdspgtsnfncm).

## Find and track jobs

Open **Jobs** to see openings in India, and remote ones you can do from India. No resume or key is needed.

Mocklith reads the public job lists on the career pages of more than 450 companies, such as Razorpay, Groww, Meesho, Swiggy, Stripe and Databricks. `apps/web/src/lib/job-boards.ts` holds the list, and you can add a company whose page runs on Greenhouse, Ashby, Lever, Workable or SmartRecruiters with one line. Searches also include [Arbeitnow](https://www.arbeitnow.com/), [Jobicy](https://jobicy.com/), [Himalayas](https://himalayas.app/), [Remote OK](https://www.remoteok.com/faq), [We Work Remotely](https://weworkremotely.com/remote-job-rss-feed), [Working Nomads](https://www.workingnomads.com/), [Remotive](https://github.com/remotive-com/remote-jobs-api) and, for India, [Youth4work](https://mcp.youth4work.com/docs).

- **Search** by job title, skill or company, in one or more places separated by commas. **Remote** finds jobs you can do from the country you work from, and **UK remote** limits those to one market.
- **Filter** by kind of work, experience, remote or office, and posting date. **More filters** has pay, the country you work from, and career pages only. Each choice searches at once. When a posting states no years, Mocklith goes by a title such as Senior or Intern.
- **Match my resume** keeps jobs that share a role and skills with your resume, best match first. The file stays in your browser, and only the roles and skills found in it are sent to your Mocklith server.
- **Practice an interview for this job**, under **Details**, saves the description and opens the interview setup.
- **Saved** holds the jobs you keep, with a status and notes for each.
- **Alerts** repeats your search while the Mocklith server runs, even with the page closed, and marks what is new. Each browser has its own alert, and one that nobody opens for 30 days ends.

The first search after the server starts takes up to a minute or two to read every career page, and jobs appear as they come in. After that each page is checked again every 30 minutes while someone is searching.

### Closed jobs

A job that is no longer on its employer's page leaves the list at the next check. If a page can't be reached for two hours, its jobs are dropped too, because they may have closed. Listings from other job boards go when they expire or after 45 days. In **Saved**, jobs that closed are marked, and you can remove them together.

### More job sources

**Search more job sites** opens a web-wide job search with your words and place. To bring wider results into Mocklith itself, set any of these in the server environment, or in `apps/web/.env.local` in a source checkout, and restart the server. Each sends your search words and place to that service and uses your account's quota there.

| Variable | Adds |
| --- | --- |
| `SERPAPI_API_KEY` | Web-wide job results through [SerpApi](https://serpapi.com/) |
| `JSEARCH_API_KEY` | Jobs from many job portals through [JSearch](https://www.openwebninja.com/api/jsearch/docs) |
| `JOOBLE_INDIA_API_KEY` | Jobs in India through [Jooble](https://in.jooble.org/api/about) |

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
