# LearnGraph AI

An AI-powered adaptive learning platform that identifies knowledge gaps, teaches missing prerequisites, and tracks student progress using Gemini 4 (`gemini-4-hydrogen`).

Finds the earlier concept a student is missing, confirms the gap with short check questions, teaches that prerequisite using the student's own mistake, and checks that they have learned it — across any topic in the engineering catalog.
## 🚀 Live Demo
**Try it here: https://learngraph-ai-la5t.onrender.com** (no login needed)

The first visit can take a minute or more, because the free server sleeps when nobody is using it.

## Demo videos

[![Watch the LearnGraph AI demo](https://img.youtube.com/vi/gFeZ4df9ukY/hqdefault.jpg)](https://youtu.be/gFeZ4df9ukY)

- **Demo video (2:30):** https://youtu.be/gFeZ4df9ukY
- **Live app recording:** https://youtu.be/j4m2SU1S248

**Event:** Gemini 4 Sprints, Hyderabad (Education track)  
**Architecture:** React + Vite + Tailwind CSS + React Flow (`@xyflow/react`) frontend, FastAPI + `google-genai` backend, single-container Cloud Run `Dockerfile` (no database or login required).

## Key Capabilities

- **Topic-independent engine:** Works across Coding & DSA, Engineering Core Subjects, and Programming Languages from `backend/data/catalog.json`, plus any custom typed topic.
- **Interactive knowledge graph:** Directed prerequisite (`requires`) and composition (`part_of`) DAG with validated structure, high-contrast colour + text status labels, and explicit `Reviewed` vs `AI-generated` badges.
- **Honest separation of roles:** Gemini 4 (`gemini-4-hydrogen`) generates graphs, diagnoses misconceptions, writes focused lessons, creates and independently verifies re-test questions, and writes qualitative evaluations; deterministic server-side rules validate graphs, grade MCQs, identify the root prerequisite gap, compute progress scores, and choose the next concept.
- **Progress tracking & local library:** Live **Gemini Progress Report** drawer and auto-saved **My Saved Knowledge Graphs** browser library (zero-credit reuse on revisit).

## Project Structure

| Path | Purpose |
|---|---|
| `research.md` | Problem, users, evidence, and alternatives |
| `BRD.md` | Business requirements, subject catalog, and acceptance tests (T1–T12) |
| `plan.md` | Architecture, build stages, deployment plan, and demo script |
| `contracts.md` | Shared API and data contracts |
| `AGENTS.md` | Rules and folder ownership for all agents |
| `progress.md` | Stage status, verified test results, and remaining blockers |
| `backend/app/` | FastAPI engine, deterministic graph rules, and `google-genai` integration |
| `backend/data/` | Subject catalog (`catalog.json`) and curated demo graphs (`graphs/`) |
| `backend/tests/` | Automated engine/API test suite and Stage 0 live verification test |
| `frontend/` | React, TypeScript, Tailwind CSS, and React Flow UI |
| `Dockerfile` | Multi-stage single-container build for Google Cloud Run |

## Running Locally

1. **Configure your Gemini API key** (never commit `backend/.env`):
   ```powershell
   Copy-Item backend\.env.example backend\.env
   # Edit backend/.env and set GEMINI_API_KEY=<your-key>
   ```
2. **Install backend dependencies** (Python 3.12/3.13):
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\pip.exe install -r backend\requirements.txt
   ```
3. **Build the frontend:**
   ```powershell
   npm --prefix frontend install
   npm --prefix frontend run build
   ```
4. **Start the app** (serves both `/api/*` and the built React UI at `http://127.0.0.1:8000`):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```
5. **Run automated tests:**
   ```powershell
   .\.venv\Scripts\python.exe -m pytest -v backend\tests\test_engine.py backend\tests\test_api.py
   ```
   To run the live Stage 0 `gemini-4-hydrogen` check (requires a valid key in `backend/.env`):
   ```powershell
   .\.venv\Scripts\python.exe -m pytest -v -s backend\tests\test_stage0_live.py
   ```
