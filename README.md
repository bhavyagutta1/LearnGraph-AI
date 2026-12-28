# LearnGraph AI

Finds the earlier concept a student is missing, teaches it, then checks that they have learned it.

**Event:** Gemini 4 Sprints, Hyderabad (Education track)
**Status:** Planning. There is no application code yet.

## What is in this folder

| File | Purpose |
|---|---|
| `research.md` | Problem, users, evidence and alternatives |
| `BRD.md` | Requirements, subjects and acceptance tests |
| `plan.md` | Architecture, build stages, deployment and demo |
| `AGENTS.md` | Rules every AI agent must follow |
| `progress.md` | What is done and what is next |
| `backend/data/catalog.json` | Every domain, subject and topic |

The `backend/app`, `backend/tests` and `frontend` folders are created during the build.

## How to start

1. Unzip this folder and open it in Antigravity.
2. Read `BRD.md` and `plan.md`, and approve them or ask for changes.
3. Start with Stage 0 in `plan.md`: test access to Gemini 4 and Cloud Run.
