# LearnGraph AI: Implementation Plan

**Status:** Draft, waiting for approval | **Date:** 28 December 2026
**Read with:** `BRD.md`. If the two disagree, the BRD wins.

> **Rule for all agents:** write no application code until the owner approves the BRD and this plan.

## 1. Architecture

```
Browser: React page
   |  /api requests
   v
Cloud Run: one container
   FastAPI engine
     |-- Catalog file      (all domains, subjects, topics)
     |-- Reviewed graphs   (two files)
     |-- Graph checker     (loops, links, missing fields)
     |-- Learning rules    (root gap, colours, next concept)
     |-- Session memory    (temporary)
     v
   Gemini 4 (gemini-4-hydrogen)
```

| Tool | Why we need it |
|---|---|
| React, Vite, Tailwind | Build the screens |
| React Flow | Draw the interactive graph |
| FastAPI | Keep Gemini access on the server and apply our rules |
| Pydantic | Check that Gemini's data has the right shape |
| Cloud Run | Host the public link |

**Left out on purpose:** database, login, vector search, agent frameworks, microservices.

## 2. Project folders

```
learngraph-ai/
  research.md  BRD.md  plan.md
  backend/
    app/           engine code (no topic names allowed)
    data/
      catalog.json
      graphs/      reviewed graphs only
    tests/
  frontend/
  Dockerfile
```

## 3. Shared data formats

The Lead Architect fixes these first. Other agents may not change them alone.

**Catalog entry**

```json
{
  "domain": "engineering-core",
  "subject_id": "operating-systems",
  "subject": "Operating Systems",
  "accepts_code": false,
  "topics": ["Deadlocks", "CPU Scheduling", "Paging"]
}
```

**Graph** (same format for reviewed and AI-generated)

```json
{
  "subject_id": "algorithms",
  "topic": "Dynamic Programming",
  "source": "reviewed",
  "target": "dynamic-programming",
  "concepts": [
    {"id": "recursion", "name": "Recursion", "description": "A function that solves smaller versions of itself"}
  ],
  "links": [
    {"from": "recursion", "to": "dynamic-programming", "type": "requires"}
  ],
  "mistakes": [
    {"id": "missing-base-case", "concept_id": "recursion", "description": "Does not say when recursion stops"}
  ]
}
```

This example is shortened. A real graph must meet the rules in BRD section 6.

**Diagnosis**

```json
{
  "error_type": "missing_prerequisite",
  "summary": "What the student misunderstood",
  "evidence": "The part of the answer that shows it",
  "suspected_concept_id": "recursion",
  "confidence": "medium"
}
```

## 4. Backend endpoints

| Endpoint | Purpose | Gemini calls |
|---|---|---|
| `GET /api/health` | Confirm the app is running | 0 |
| `GET /api/catalog` | List subjects and topics | 0 |
| `POST /api/session` | Start a topic and load or create its graph | 0-2 |
| `POST /api/diagnose` | Diagnose the input and create check questions | 2-3 |
| `POST /api/check` | Mark checks and find the root gap | 0 |
| `POST /api/teach` | Create the lesson | 1 |
| `POST /api/question` | Create and verify a new question | 1-4 |
| `POST /api/evaluate` | Evaluate the answer and update the graph | 0-1 |

Correct answers stay on the server and are never sent to the browser before the student answers. The figures leave out retries after a failed connection.

## 5. Gemini setup

- **Model:** `gemini-4-hydrogen`, stored as one setting.
- **Warning:** Google's `gemini-api` skill defaults to `gemini-helium`, described as following Gemini 4. **Do not use it for this event.**
- **Library:** `google-genai` for Python. Do not use the older `google-generativeai` package.
- **Access:** use Cloud Run's Google identity with the `roles/aiplatform.user` role, so there is no key to leak. If the event only provides an API key, store it in Secret Manager.
- **Location:** try `global` first. One line of Google's skill mentions the `eu` endpoint for this model, so confirm with a test call.
- **Thinking level:** start at `low`. Raise it for graphs or diagnosis only if quality is poor.
- **Output:** use a fixed JSON schema, then check it again with Pydantic.

| Failure | Response |
|---|---|
| Invalid data or missing fields | Ask once more, then show an error |
| Too many requests (429) | Wait briefly, retry once, then show "busy" |
| Network failure or timeout | Retry once, then show "Try again" |
| Unknown concept ID | Reject the response and retry once |
| Blocked or empty response | Ask the student to rephrase |

## 6. Google Agent Skills

Install only these from `google/skills`:

| Skill | Used for |
|---|---|
| `gemini-api` | Gemini calls and JSON output |
| `cloud-run-basics` | Deployment |
| `gcloud` | Safe Google Cloud commands |
| `google-cloud-recipe-auth` | Permissions without keys |

```
npx skills add google/skills
```

Select the four skills, then **Antigravity**, then **Global**. We found no general React, FastAPI or app-testing skill in this repository.

## 7. Agent team

| Agent | Can edit | Main job |
|---|---|---|
| Lead Architect | Documents, shared formats | Fix interfaces and review work |
| AI and Backend | `backend/` | Engine, Gemini calls, graph checks |
| Frontend | `frontend/` | Screens and graph |
| QA and Deployment | `backend/tests/`, `Dockerfile` | Test, report bugs, deploy |

Run them mostly one after another to save credits and avoid conflicts. QA reports app bugs, and the folder's owner fixes them.

## 8. Build stages

Times are estimates and assume about five hours. Adjust once the deadline is known.

| Stage | Work | Finished when | Time |
|---|---|---|---|
| 0. Access | Test one Gemini 4 call and Cloud Run permissions | Both work in the event project | 20 min |
| 1. Live shell | Put a basic page and health check online | Public link opens on a phone | 30 min |
| 2. Engine | Catalog, graphs, checker, diagnosis, root gap, teaching, re-test | T1 works without screens | 80 min |
| 3. Screens | Topic picker, input, diagnosis, graph, lesson, question | T1 works in the browser | 70 min |
| 4. All subjects | Second reviewed graph and AI-generated graphs | T2-T7 pass | 45 min |
| 5. Harden | Errors, limits, phone layout | T8-T11 pass | 25 min |
| 6. Finish | Final deployment and rehearsal | T12 passes; demo rehearsed twice | 30 min |

**After each stage:** test it, explain the change in plain English, save a working version, then continue.

**If time runs short, cut in this order:** P1 features, extra graph interactions, then the second reviewed graph. **Never cut** real Gemini calls, check questions, the re-test or the public link.

## 9. Deployment

1. Use the event Google account and its project.
2. Pack the frontend and backend into one container.
3. Deploy to Cloud Run with public access.
4. Set maximum instances to **1**, because session memory is not shared between copies.
5. Leave minimum instances at **0** to save credits. Open the link shortly before the demo.
6. Set a budget alert if the account allows it. An alert warns you but does not stop spending.

## 10. Risks

| Risk | Response |
|---|---|
| Event account blocks Gemini or Cloud Run | Stage 0 finds this early. Ask a mentor at once. |
| AI-generated graph is wrong | Automatic checks, visible label, reviewed demo topics |
| Generated question has a wrong answer | Second Gemini call must agree |
| Live response is slow | Progress messages. Start the demo with a reviewed topic. |
| Agents hardcode a demo topic | T11 checks the engine code |
| Public link uses up credits | Input, session and daily limits |

## 11. Demo (about 3 minutes)

1. **Problem (20 sec):** "A wrong answer is a symptom. LearnGraph finds the cause."
2. **Dynamic Programming (90 sec):** submit a wrong answer, answer the checks, see recursion turn red, read the lesson, pass the new question and see it turn green.
3. **Any subject (45 sec):** let a judge pick a topic and create its graph live.
4. **How it works (25 sec):** "Gemini diagnoses and teaches. Our rules check its output, and the graph chooses what comes next."

**Backup:** keep a screen recording of a successful run. Say clearly that it is a recording if you use it.

### Likely judge questions

| Question | Short answer |
|---|---|
| How is this different from a chatbot? | It confirms the gap, uses the graph to choose the lesson, then re-tests. |
| How do you know the graph is right? | We reviewed two. Others pass automatic checks and are labelled AI-generated. |
| Is anything hardcoded? | The subject list and two reviewed graphs are data files. The engine contains no topic names. |
| Does it improve learning? | We have not measured that yet. The next step is a student trial. |

## 12. Approval

- [ ] Architecture approved
- [ ] Build stages approved
- [ ] Deadline confirmed: ____________
