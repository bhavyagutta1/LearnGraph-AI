# Progress

## Approvals

- [x] BRD approved (owner instructed to proceed with implementation on 28 Dec 2026)
- [x] Plan approved (owner instructed to proceed with implementation on 28 Dec 2026)
- [x] Submission deadline confirmed: 29 Dec 2026, 11:59 PM IST

## Stages

| Stage | Status | Test result |
|---|---|---|
| Research and planning documents | Approved | Shared contracts (`contracts.md`) and 2 demo graphs created |
| 0. Access test | **PASSED** | `test_stage0_live_gemini_4_hydrogen` **PASSED** (`3.04s`, structured JSON on `gemini-4-hydrogen`); Cloud Run access confirmed (`asia-south1`) |
| 1. Live shell | **PASSED** | Deployed to Cloud Run (`https://learngraph-ai-1031099560849.asia-south1.run.app`); `GET /api/health` (`200`), `GET /api/catalog` (`3` domains / `21` subjects), `GET /` SPA (`200`) verified |
| 2. Engine | **PASSED** (30/30 offline + live T1–T8) | `pytest`: **30/30 passed**; live `gemini-4-hydrogen` full journey verified across all 3 domains |
| 3. Screens | **PASSED** | Airy sky-blue & turquoise SaaS dashboard, centerpiece Knowledge Graph, **Gemini Progress Report** header button + drawer + progress strip, **My Saved Knowledge Graphs** auto-save library + header drawer, dedicated Step 8 `ResultsScreen`; `tsc --noEmit` + `vite build` **0 errors**, `0` secret leaks |
| 4. All subjects | **PASSED live** (T1–T7) | Live end-to-end journeys passed for T1 (DP), T2 (DBMS Normalization), T3 (Linked Lists + code), T4 (OS Deadlocks), T5 (TCP Handshake), T6 (Python Mutable Defaults + code), T7 (Typed custom topic: Fenwick Trees), plus Saved Graph zero-credit reuse (`0.01s`, `0` calls) |
| 5. Harden | **PASSED** (T8–T11) | Live T8 (`no_error` -> `skip_lesson=True`), T9 (empty/>4000 chars rejected), T10 (Gemini unavailable -> `503` `ErrorEnvelope`, no fake result), T11 (0 topic names in `backend/app/`), 0 answer leaks on live payloads, `backend/.env` isolated |
| 6. Finish | **Deployed (T12 pending)** | Cloud Run live at `https://learngraph-ai-1031099560849.asia-south1.run.app`; awaiting owner confirmation of T12 mobile phone test |

## Final Acceptance Matrix (BRD Section 9)

| # | Test | Status | Evidence |
|---|---|---|---|
| T1 | Dynamic Programming | **PASS (Live)** | `22.9s` total (`diag=8.3s`, `teach=4.1s`, `q=6.6s`, `eval=3.8s`), `root_gap=recursion`, `verified_q=True`, `calls=6` |
| T2 | DBMS Normalization | **PASS (Live + Unit)** | Live full journey `26.3s` (`verified_q=True`, `calls=6`); deterministic `functional-dependencies` root-gap verified in `test_engine.py` |
| T3 | Linked Lists (with code) | **PASS (Live)** | `30.7s` total, AI-generated 7-concept graph (`6.1s`), `verified_q=True`, `calls=7` |
| T4 | OS: Deadlocks | **PASS (Live)** | `29.8s` total, AI-generated 7-concept graph (`6.0s`), `root_gap=coffman-conditions`, `verified_q=True`; Saved Graph reuse `0.01s` (`0` calls) |
| T5 | Computer Networks: TCP Handshake | **PASS (Live)** | `32.0s` total, AI-generated 7-concept graph (`7.2s`), `verified_q=True`, `calls=7` |
| T6 | Python: Mutable Default Arguments (with code) | **PASS (Live)** | `29.6s` total, AI-generated 6-concept graph (`6.3s`), `verified_q=True`, `calls=7` |
| T7 | Typed topic not in list (`Fenwick Trees`) | **PASS (Live)** | `5.7s`, valid 7-concept / 6-link / 3-mistake DAG labelled `ai-generated` |
| T8 | Correct answer submitted | **PASS (Live)** | `2.9s`, `error_type=no_error`, `skip_lesson=True`, `checks=0` (did not invent a mistake) |
| T9 | Empty / >4,000-char input | **PASS (Automated)** | Rejected cleanly with `400`/`422`, no crash |
| T10 | Gemini unavailable | **PASS (Automated + Offline)** | `HTTP 503` `ErrorEnvelope` (`retryable: true`), zero fake results |
| T11 | Engine code topic-name scan | **PASS (Automated)** | Zero topic/subject names in `backend/app/` |
| T12 | Public Cloud Run URL on phone (mobile data) | **PENDING** | Cloud Run deployed (`https://learngraph-ai-1031099560849.asia-south1.run.app`); awaiting owner confirmation of phone test over mobile data |

## Graph reviews

| Graph | Reviewed by a person? | Reviewer |
|---|---|---|
| Dynamic Programming | No | |
| DBMS Normalization | No | |

A graph may use the "Reviewed" label only after a person has checked it. Both files in `backend/data/graphs/` currently use `"source": "ai-generated"` until reviewed.

## Links and notes

- Public link: https://learngraph-ai-la5t.onrender.com
- 29 December 2026: Cloud Run stopped after the event billing account was closed. The app now runs on Render.
- Submission deadline: 29 Dec 2026, 11:59 PM IST
- Every live Gemini step completed in **2.9s – 9.4s** (under the 15s BRD Section 8 target).
