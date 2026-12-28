# LearnGraph AI: Shared API and Data Contracts

**Owner:** Lead Architect  
**Applies to:** `backend/app/`, `frontend/`, `backend/tests/`  
**Rule:** Other agents must follow these exact request/response shapes. If anything conflicts with `BRD.md`, `BRD.md` wins.

---

## 1. Non-Negotiable Rules

1. **Zero topic/subject names in `backend/app/` engine code.** Topics live only in `backend/data/catalog.json` and `backend/data/graphs/*.json`.
2. **Gemini model:** `gemini-4-hydrogen` only (`GEMINI_MODEL` env var defaulting to `gemini-4-hydrogen`). Never use `gemini-helium`.
3. **Python SDK:** `google-genai` only (`from google import genai`). Never use `google-generativeai`.
4. **No fake live responses:** Never return a mock or hardcoded response disguised as a live Gemini response. If Gemini credentials are missing or Gemini fails after one retry, return a clear structured error (`503` or `502`) with `retryable: true`.
5. **Answer secrecy:** Never send `correct_option_id` or marking-guide answers to the browser before the student submits an answer.
6. **Student text safety:** Never execute student code. Always wrap student text/code as untrusted data delimiters in Gemini prompts.
7. **Cost & input limits:**
   - Max student input: `4000` characters.
   - Max topic length: `120` characters.
   - Session Gemini call cap: `20` calls per session (`MAX_CALLS_PER_SESSION`).
   - App daily Gemini call cap: `200` calls per UTC day (`MAX_CALLS_PER_DAY`).

---

## 2. Core Data Shapes

### Graph (`GraphSchema`)
```json
{
  "subject_id": "algorithms",
  "topic": "Dynamic Programming",
  "source": "ai-generated",
  "target": "dynamic-programming",
  "concepts": [
    {
      "id": "recursion",
      "name": "Recursion",
      "description": "A function that solves smaller instances of the same problem."
    }
  ],
  "links": [
    {
      "from": "recursion",
      "to": "dynamic-programming",
      "type": "requires"
    }
  ],
  "mistakes": [
    {
      "id": "missing-base-case",
      "concept_id": "recursion",
      "description": "Omits or misstates the stopping condition for recursion."
    }
  ]
}
```
- `source`: `"reviewed"` or `"ai-generated"` (curated files in `backend/data/graphs/` stay `"ai-generated"` until a human signs off in `progress.md`).
- `links[].type`: `"requires"` (determines teaching order; must be a DAG with >=1 edge) or `"part_of"`.
- Must have `5 <= len(concepts) <= 10`, unique IDs, no dangling link/mistake IDs, `>= 3` mistakes.

### Concept Node Status & Colour Map (`concept_states`)
Dictionary keyed by `concept.id`:
```json
{
  "recursion": {
    "status": "incorrect",
    "colour": "red",
    "label": "Gap confirmed"
  }
}
```
Allowed states (BRD Section 6 — every colour has an explicit text label):
- `correct` -> `colour: "green"`, `label: "Evidence so far"`
- `incorrect` -> `colour: "red"`, `label: "Gap confirmed"`
- `suspected` -> `colour: "amber"`, `label: "Suspected gap"`
- `unchecked` -> `colour: "grey"`, `label: "Not checked"`

### Diagnosis (`DiagnosisSchema`)
```json
{
  "error_type": "missing_prerequisite",
  "summary": "Plain-English summary of what the student misunderstood.",
  "evidence": "Quote or reference to the student's answer.",
  "suspected_concept_id": "recursion",
  "confidence": "medium"
}
```
Allowed `error_type` values (BRD F7):
- `"concept_gap"`
- `"missing_prerequisite"`
- `"logic_error"`
- `"syntax_error"`
- `"calculation_slip"`
- `"incomplete_answer"`
- `"no_error"`
- `"unsure"`

Allowed `confidence` values: `"low"`, `"medium"`, `"high"`.

### Public Check Question (sent to browser — NO `correct_option_id`!)
```json
{
  "id": "chk-1",
  "concept_id": "recursion",
  "prompt": "What happens if a recursive function has no base case?",
  "options": [
    {"id": "a", "text": "It returns 0 automatically."},
    {"id": "b", "text": "It recurses until the call stack overflows."},
    {"id": "c", "text": "It runs in constant O(1) space."},
    {"id": "d", "text": "It converts into a loop."}
  ]
}
```

### Lesson (`LessonSchema`)
```json
{
  "concept_id": "recursion",
  "concept_name": "Recursion",
  "title": "Fixing the Missing Base Case",
  "explanation": "Short, clear explanation tied to the student's mistake.",
  "example": "Small worked example (text or short code snippet).",
  "checkpoint_prompt": "One quick reflection or mini-check question before the re-test."
}
```

### Public Re-test Question (`QuestionPublicSchema` — NO answer key!)
```json
{
  "id": "q-1",
  "concept_id": "recursion",
  "question_type": "mcq",
  "prompt": "Question text...",
  "options": [
    {"id": "a", "text": "..."},
    {"id": "b", "text": "..."},
    {"id": "c", "text": "..."},
    {"id": "d", "text": "..."}
  ],
  "difficulty": "standard"
}
```
- `question_type`: `"mcq"` or `"written"` (for `"written"`, `options` is `[]`).
- `difficulty`: `"foundational"`, `"standard"`, or `"harder"` (used when skipping lesson on `"no_error"`).

### Learning Intelligence Progress (`LearningProgressSchema`)
Included as `progress` on `POST /api/session`, `POST /api/diagnose`, `POST /api/check`, `POST /api/teach`, and `POST /api/evaluate`.

- **Strict honesty rule:** `overall_percent`, `milestones`, `concept_progress[].mastery_status`, and `history` are computed **100% deterministically on the server from verified session evidence**. Gemini never invents percentages or marks a concept mastered without server-verified evidence.
- `gemini_insight` and `gemini_next_advice` are **only** populated from real `gemini-4-hydrogen` calls (`null` before the first live Gemini call).

```json
{
  "overall_percent": 38,
  "milestones": [
    {"id": "initial_understanding", "label": "Initial understanding", "status": "completed"},
    {"id": "prerequisite_diagnosis", "label": "Prerequisite diagnosis", "status": "completed"},
    {"id": "concept_understanding", "label": "Concept understanding", "status": "improving"},
    {"id": "retest_performance", "label": "Retest performance", "status": "pending"}
  ],
  "concept_progress": [
    {
      "concept_id": "recursion",
      "concept_name": "Recursion",
      "mastery_status": "learning",
      "mastery_label": "Learning",
      "evidence_note": "Lesson studied after check gap"
    }
  ],
  "history": [
    {
      "step": "diagnose",
      "label": "Initial diagnosis completed",
      "overall_percent": 4,
      "delta_percent": 4,
      "outcome": "Suspected gap: Recursion"
    }
  ],
  "gemini_insight": "Real Gemini 4 qualitative assessment of the student's demonstrated understanding so far (null before first Gemini call).",
  "gemini_next_advice": "Real Gemini 4 suggestion on what to focus on next (null if not yet generated).",
  "recommended_next_concept_id": "recursion",
  "recommended_next_concept_name": "Recursion",
  "recommended_next_reason": "Graph-determined reason for the next concept."
}
```
Allowed `mastery_status` values: `"not_started"`, `"learning"`, `"needs_review"`, `"mastered"`.  
Allowed `milestone.status` values: `"pending"`, `"improving"`, `"needs_review"`, `"completed"`.

### Error Envelope (all 4xx/5xx API errors)
```json
{
  "detail": "Clear human-readable error message.",
  "code": "GEMINI_UNAVAILABLE",
  "retryable": true
}
```

---

## 3. REST API Endpoints

### `GET /api/health`
Response `200`:
```json
{
  "status": "ok",
  "model": "gemini-4-hydrogen",
  "gemini_configured": false
}
```

### `GET /api/catalog`
Response `200`:
```json
{
  "domains": [
    {
      "id": "coding-dsa",
      "name": "Coding and DSA",
      "subjects": [
        {
          "domain": "coding-dsa",
          "domain_name": "Coding and DSA",
          "subject_id": "algorithms",
          "subject": "Algorithms",
          "accepts_code": true,
          "topics": ["Searching", "Sorting", "..."]
        }
      ]
    }
  ]
}
```

### `POST /api/session`
Request:
```json
{
  "subject_id": "algorithms",
  "topic": "Dynamic Programming",
  "saved_graph": null
}
```
(`saved_graph` is optional: when a student revisits a previously generated graph from their local Saved Graphs library, the server validates it via `graph_validator` and reuses it with `0` Gemini calls instead of regenerating.)
Response `200`:
```json
{
  "session_id": "uuid-string",
  "subject_id": "algorithms",
  "subject": "Algorithms",
  "accepts_code": true,
  "topic": "Dynamic Programming",
  "graph": { "...GraphSchema..." },
  "concept_states": { "...map of concept_id -> state..." },
  "calls_used": 0,
  "calls_limit": 20
}
```

### `POST /api/diagnose`
Request:
```json
{
  "session_id": "uuid-string",
  "student_input": "Student answer, question, or code (1..4000 chars)",
  "input_mode": "text"
}
```
(`input_mode`: `"text"` or `"code"`)

Response `200`:
```json
{
  "session_id": "uuid-string",
  "diagnosis": { "...DiagnosisSchema..." },
  "skip_lesson": false,
  "check_questions": [ "...1-3 Public Check Questions (empty if skip_lesson=true)..." ],
  "concept_states": { "...updated concept_states..." },
  "calls_used": 2,
  "calls_limit": 20
}
```

### `POST /api/check`
Request:
```json
{
  "session_id": "uuid-string",
  "answers": [
    {"question_id": "chk-1", "selected_option_id": "b"}
  ]
}
```
Response `200`:
```json
{
  "session_id": "uuid-string",
  "results": [
    {
      "question_id": "chk-1",
      "concept_id": "recursion",
      "selected_option_id": "b",
      "correct_option_id": "b",
      "is_correct": true,
      "explanation": "Short explanation of why the correct option is right."
    }
  ],
  "root_gap_concept_id": "recursion",
  "root_gap_reason": "Plain-English explanation of why the graph chose this root gap.",
  "treated_as_slip": false,
  "concept_states": { "...updated concept_states..." }
}
```

### `POST /api/teach`
Request:
```json
{
  "session_id": "uuid-string",
  "concept_id": "recursion"
}
```
(`concept_id` optional — defaults to the session's `root_gap_concept_id`.)

Response `200`:
```json
{
  "session_id": "uuid-string",
  "lesson": { "...LessonSchema..." },
  "calls_used": 3,
  "calls_limit": 20
}
```

### `POST /api/question`
Request:
```json
{
  "session_id": "uuid-string",
  "concept_id": "recursion",
  "difficulty": "standard"
}
```
(`concept_id` optional — defaults to `root_gap_concept_id` or `graph.target` if skipping lesson; `difficulty` optional — `"foundational" | "standard" | "harder"`.)

Response `200`:
```json
{
  "session_id": "uuid-string",
  "question": { "...QuestionPublicSchema..." },
  "verified": true,
  "calls_used": 5,
  "calls_limit": 20
}
```

### `POST /api/evaluate`
Request:
```json
{
  "session_id": "uuid-string",
  "question_id": "q-1",
  "selected_option_id": "b",
  "written_answer": null
}
```
Response `200`:
```json
{
  "session_id": "uuid-string",
  "question_id": "q-1",
  "concept_id": "recursion",
  "concept_name": "Recursion",
  "is_correct": true,
  "score_percent": 100,
  "checks_correct": 2,
  "checks_total": 3,
  "feedback": "Clear explanation of what was right or missing.",
  "correct_answer": "b",
  "ai_evaluation": {
    "overall_assessment": "Genuine Gemini 4 written evaluation of the student's understanding across the session.",
    "understood_correctly": [
      "Correctly identified why a base case stops recursive calls."
    ],
    "remaining_gaps": [
      "Watch out for overlapping subproblems when applying recursion to DP."
    ],
    "prerequisite_status": "mastered",
    "prerequisite_status_label": "Prerequisite cleared (evidence so far)",
    "study_tip": "Try tracing the recursion tree for a small input like n=4 to spot repeated calls."
  },
  "concept_states": { "...updated concept_states..." },
  "next_concept_id": "overlapping-subproblems",
  "next_concept_name": "Overlapping Subproblems",
  "next_step_reason": "Plain-English explanation of why this concept comes next.",
  "calls_used": 6,
  "calls_limit": 20
}
```
Notes on `/api/evaluate`:
- Objective MCQ grading (`is_correct`) is ALWAYS computed deterministically on the server from the stored `correct_option_id`.
- Every evaluation (MCQ and written) makes ONE genuine `gemini-4-hydrogen` call to produce `ai_evaluation` (`FinalEvaluationSchema`). For written answers, that same single Gemini call also evaluates against the server-side marking guide.
- `prerequisite_status`: `"mastered"` (label `"Prerequisite cleared (evidence so far)"`, when `is_correct` is `true`) or `"needs_review"` (label `"Prerequisite still needs practice"`, when `is_correct` is `false`).
- `score_percent`: integer `0..100` summarizing objective performance across check questions + re-test (`round(100 * (checks_correct + (1 if is_correct else 0)) / (checks_total + 1))`).
