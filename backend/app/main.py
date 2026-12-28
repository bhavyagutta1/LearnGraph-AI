from __future__ import annotations

from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.app.catalog_store import CatalogStore
from backend.app.config import Settings, get_settings
from backend.app.gemini_service import GeminiService, GeminiServiceError
from backend.app.graph_validator import GraphValidationError, validate_graph
from backend.app.learning_rules import (
    apply_diagnosis,
    choose_next_concept,
    compute_learning_progress,
    find_root_gap,
    grade_check_answers,
    init_concept_states,
    make_concept_state,
    select_check_concepts,
)
from backend.app.schemas import (
    CatalogResponse,
    CheckRequest,
    CheckResponse,
    DiagnoseRequest,
    DiagnoseResponse,
    ErrorEnvelope,
    EvaluateRequest,
    EvaluateResponse,
    HealthResponse,
    LearningProgressSchema,
    ProgressHistoryEntry,
    QuestionRequest,
    QuestionResponse,
    SessionCreateRequest,
    SessionCreateResponse,
    TeachRequest,
    TeachResponse,
)
from backend.app.session_store import (
    RateLimitError,
    SessionNotFoundError,
    SessionRecord,
    SessionStore,
)


def _error_response(
    *,
    status_code: int,
    detail: str,
    code: str,
    retryable: bool = False,
) -> JSONResponse:
    envelope = ErrorEnvelope(detail=detail, code=code, retryable=retryable)
    return JSONResponse(status_code=status_code, content=envelope.model_dump())


def _build_and_record_progress(
    record: SessionRecord,
    *,
    step: Optional[str] = None,
    label: Optional[str] = None,
    outcome: Optional[str] = None,
    recommended_next: Optional[tuple[Optional[str], Optional[str], str]] = None,
) -> LearningProgressSchema:
    progress = compute_learning_progress(
        record.graph,
        record.concept_states,
        taught_concept_ids=record.taught_concept_ids,
        diagnosis=record.diagnosis,
        skip_lesson=record.skip_lesson,
        check_results=record.check_results,
        retest_outcomes=record.retest_outcomes,
        root_gap_concept_id=record.root_gap_concept_id,
        history=record.progress_history,
        gemini_insight=record.gemini_insight,
        gemini_next_advice=record.gemini_next_advice,
        recommended_next=recommended_next,
    )
    if step and label and outcome:
        delta = progress.overall_percent - record.last_overall_percent
        entry = ProgressHistoryEntry(
            step=step,
            label=label,
            overall_percent=progress.overall_percent,
            delta_percent=delta,
            outcome=outcome,
        )
        record.progress_history.append(entry)
        record.last_overall_percent = progress.overall_percent
        progress.history = [e.model_copy() for e in record.progress_history]
    else:
        record.last_overall_percent = progress.overall_percent
    return progress


def create_app(
    *,
    settings: Optional[Settings] = None,
    catalog_store: Optional[CatalogStore] = None,
    session_store: Optional[SessionStore] = None,
    gemini_service: Optional[GeminiService] = None,
) -> FastAPI:
    cfg = settings or get_settings()
    catalog = catalog_store or CatalogStore(cfg.data_dir)
    sessions = session_store or SessionStore(
        max_calls_per_session=cfg.max_calls_per_session,
        max_calls_per_day=cfg.max_calls_per_day,
    )
    gemini = gemini_service or GeminiService(cfg)

    app = FastAPI(title="LearnGraph AI", version="1.0.0")

    app.state.settings = cfg
    app.state.catalog_store = catalog
    app.state.session_store = sessions
    app.state.gemini_service = gemini

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # --- Global Error Handlers (ErrorEnvelope) ---

    @app.exception_handler(GeminiServiceError)
    async def handle_gemini_error(_request: Request, exc: GeminiServiceError) -> JSONResponse:
        return _error_response(
            status_code=exc.status_code,
            detail=exc.detail,
            code=exc.code,
            retryable=exc.retryable,
        )

    @app.exception_handler(SessionNotFoundError)
    async def handle_session_not_found(_request: Request, exc: SessionNotFoundError) -> JSONResponse:
        return _error_response(
            status_code=404,
            detail=str(exc),
            code="SESSION_NOT_FOUND",
            retryable=False,
        )

    @app.exception_handler(RateLimitError)
    async def handle_rate_limit(_request: Request, exc: RateLimitError) -> JSONResponse:
        return _error_response(
            status_code=429,
            detail=exc.detail,
            code=exc.code,
            retryable=False,
        )

    @app.exception_handler(GraphValidationError)
    async def handle_graph_validation(_request: Request, exc: GraphValidationError) -> JSONResponse:
        return _error_response(
            status_code=502,
            detail=f"Generated concept graph did not pass validation: {exc}",
            code="INVALID_GRAPH",
            retryable=True,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_request_validation(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first_err = exc.errors()[0] if exc.errors() else {}
        msg = first_err.get("msg", "Invalid request payload.")
        return _error_response(
            status_code=422,
            detail=str(msg),
            code="VALIDATION_ERROR",
            retryable=False,
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(_request: Request, exc: HTTPException) -> JSONResponse:
        if isinstance(exc.detail, dict):
            return _error_response(
                status_code=exc.status_code,
                detail=str(exc.detail.get("detail", "Request failed.")),
                code=str(exc.detail.get("code", "HTTP_ERROR")),
                retryable=bool(exc.detail.get("retryable", False)),
            )
        return _error_response(
            status_code=exc.status_code,
            detail=str(exc.detail),
            code="HTTP_ERROR",
            retryable=False,
        )

    # --- API Endpoints ---

    @app.get("/api/health", response_model=HealthResponse)
    def get_health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            model=cfg.gemini_model,
            gemini_configured=cfg.gemini_configured,
        )

    @app.get("/api/catalog", response_model=CatalogResponse)
    def get_catalog() -> CatalogResponse:
        return catalog.get_catalog()

    @app.post("/api/session", response_model=SessionCreateResponse)
    def create_session(req: SessionCreateRequest) -> SessionCreateResponse:
        subject = catalog.get_subject(req.subject_id)
        if subject is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "detail": f"Unknown subject_id '{req.subject_id}'.",
                    "code": "SUBJECT_NOT_FOUND",
                    "retryable": False,
                },
            )

        topic = req.topic.strip()
        if not topic:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": "Please enter or choose a topic.",
                    "code": "EMPTY_TOPIC",
                    "retryable": False,
                },
            )
        if len(topic) > cfg.max_topic_chars:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": f"Topic name must be {cfg.max_topic_chars} characters or fewer.",
                    "code": "TOPIC_TOO_LONG",
                    "retryable": False,
                },
            )

        calls_made = 0
        graph = catalog.find_saved_graph(subject.subject_id, topic)
        if graph is None and req.saved_graph is not None:
            if req.saved_graph.subject_id.strip() != subject.subject_id:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": "Saved graph subject_id does not match the requested subject.",
                        "code": "INVALID_SAVED_GRAPH",
                        "retryable": False,
                    },
                )
            errors = validate_graph(req.saved_graph)
            if errors:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": f"Saved graph did not pass validation: {'; '.join(errors)}",
                        "code": "INVALID_SAVED_GRAPH",
                        "retryable": False,
                    },
                )
            graph = req.saved_graph.model_copy(
                deep=True,
                update={
                    "source": "ai-generated",
                    "subject_id": subject.subject_id,
                    "topic": topic,
                },
            )
        elif graph is None:
            sessions.check_budget(session_id=None, needed=1)
            graph, calls_made = gemini.generate_graph(
                subject_id=subject.subject_id,
                subject=subject.subject,
                topic=topic,
            )
            sessions.record_calls(calls_made, session_id=None)

        concept_states = init_concept_states(graph)
        record = sessions.create_session(
            subject_id=subject.subject_id,
            subject=subject.subject,
            accepts_code=subject.accepts_code,
            topic=graph.topic,
            graph=graph,
            concept_states=concept_states,
            initial_calls=calls_made,
        )

        progress = _build_and_record_progress(record)

        return SessionCreateResponse(
            session_id=record.session_id,
            subject_id=record.subject_id,
            subject=record.subject,
            accepts_code=record.accepts_code,
            topic=record.topic,
            graph=record.graph,
            concept_states=record.concept_states,
            progress=progress,
            calls_used=record.calls_used,
            calls_limit=sessions.max_calls_per_session,
        )

    @app.post("/api/diagnose", response_model=DiagnoseResponse)
    def diagnose(req: DiagnoseRequest) -> DiagnoseResponse:
        student_input = req.student_input.strip()
        if not student_input:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": "Please enter a question, answer, or code snippet before diagnosing.",
                    "code": "EMPTY_INPUT",
                    "retryable": False,
                },
            )
        if len(student_input) > cfg.max_input_chars:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": f"Submission is too long. Please keep it under {cfg.max_input_chars} characters.",
                    "code": "INPUT_TOO_LONG",
                    "retryable": False,
                },
            )

        record = sessions.get_session(req.session_id)
        sessions.check_budget(session_id=record.session_id, needed=1)

        diagnosis, diag_calls = gemini.diagnose_submission(
            graph=record.graph,
            student_input=student_input,
            input_mode=req.input_mode,
        )
        sessions.record_calls(diag_calls, session_id=record.session_id)

        record.last_student_input = student_input
        record.last_input_mode = req.input_mode
        record.diagnosis = diagnosis
        record.concept_states = apply_diagnosis(record.concept_states, diagnosis)
        if diagnosis.learning_insight:
            record.gemini_insight = diagnosis.learning_insight
        if diagnosis.next_advice:
            record.gemini_next_advice = diagnosis.next_advice

        if diagnosis.error_type == "no_error":
            record.skip_lesson = True
            record.check_questions = []
            record.root_gap_concept_id = record.graph.target
            public_checks = []
        else:
            record.skip_lesson = False
            target_concept_ids = select_check_concepts(
                record.graph,
                diagnosis.suspected_concept_id,
                max_count=3,
            )
            sessions.check_budget(session_id=record.session_id, needed=1)
            check_questions, check_calls = gemini.generate_check_questions(
                graph=record.graph,
                diagnosis=diagnosis,
                target_concept_ids=target_concept_ids,
                student_input=student_input,
            )
            sessions.record_calls(check_calls, session_id=record.session_id)
            record.check_questions = check_questions
            public_checks = [q.to_public() for q in check_questions]

        concept_names = {c.id: c.name for c in record.graph.concepts}
        suspected_name = concept_names.get(
            diagnosis.suspected_concept_id, diagnosis.suspected_concept_id
        )
        diag_outcome = (
            "No error detected — ready for a harder question"
            if record.skip_lesson
            else f"Suspected gap: {suspected_name}"
        )
        progress = _build_and_record_progress(
            record,
            step="diagnose",
            label="Initial diagnosis completed",
            outcome=diag_outcome,
        )

        return DiagnoseResponse(
            session_id=record.session_id,
            diagnosis=diagnosis,
            skip_lesson=record.skip_lesson,
            check_questions=public_checks,
            concept_states=record.concept_states,
            progress=progress,
            calls_used=record.calls_used,
            calls_limit=sessions.max_calls_per_session,
        )

    @app.post("/api/check", response_model=CheckResponse)
    def check_answers(req: CheckRequest) -> CheckResponse:
        record = sessions.get_session(req.session_id)
        if not record.check_questions:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": "There are no active check questions for this session.",
                    "code": "NO_ACTIVE_CHECKS",
                    "retryable": False,
                },
            )

        valid_qids = {q.id for q in record.check_questions}
        for ans in req.answers:
            if ans.question_id not in valid_qids:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": f"Unknown check question_id '{ans.question_id}'.",
                        "code": "INVALID_QUESTION_ID",
                        "retryable": False,
                    },
                )

        results, updated_states = grade_check_answers(
            record.check_questions,
            req.answers,
            record.concept_states,
        )
        suspected_id = (
            record.diagnosis.suspected_concept_id
            if record.diagnosis is not None
            else record.graph.target
        )
        root_gap_id, root_gap_reason, treated_as_slip = find_root_gap(
            record.graph,
            updated_states,
            suspected_id,
        )

        record.concept_states = updated_states
        record.check_results = results
        record.root_gap_concept_id = root_gap_id
        record.treated_as_slip = treated_as_slip

        concept_names = {c.id: c.name for c in record.graph.concepts}
        root_name = concept_names.get(root_gap_id, root_gap_id)
        passed_checks = sum(1 for r in results if r.is_correct)
        check_outcome = (
            f"{passed_checks}/{len(results)} checks passed — likely slip ({root_name})"
            if treated_as_slip
            else f"{passed_checks}/{len(results)} checks passed — root gap: {root_name}"
        )
        progress = _build_and_record_progress(
            record,
            step="check",
            label="Prerequisite checks graded",
            outcome=check_outcome,
        )

        return CheckResponse(
            session_id=record.session_id,
            results=results,
            root_gap_concept_id=root_gap_id,
            root_gap_reason=root_gap_reason,
            treated_as_slip=treated_as_slip,
            concept_states=record.concept_states,
            progress=progress,
        )

    @app.post("/api/teach", response_model=TeachResponse)
    def teach(req: TeachRequest) -> TeachResponse:
        record = sessions.get_session(req.session_id)
        valid_ids = {c.id for c in record.graph.concepts}

        concept_id = (
            req.concept_id
            or record.root_gap_concept_id
            or (record.diagnosis.suspected_concept_id if record.diagnosis else None)
            or record.graph.target
        )
        if concept_id not in valid_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": f"Unknown concept_id '{concept_id}' for this topic graph.",
                    "code": "INVALID_CONCEPT_ID",
                    "retryable": False,
                },
            )

        sessions.check_budget(session_id=record.session_id, needed=1)
        lesson, calls_made = gemini.generate_lesson(
            graph=record.graph,
            concept_id=concept_id,
            diagnosis=record.diagnosis,
            student_input=record.last_student_input,
            treated_as_slip=record.treated_as_slip,
        )
        sessions.record_calls(calls_made, session_id=record.session_id)
        record.lesson = lesson
        record.taught_concept_ids.add(lesson.concept_id)
        if lesson.learning_insight:
            record.gemini_insight = lesson.learning_insight
        if lesson.next_advice:
            record.gemini_next_advice = lesson.next_advice

        progress = _build_and_record_progress(
            record,
            step="teach",
            label=f"Studied lesson: {lesson.concept_name}",
            outcome=f"Completed focused lesson on {lesson.concept_name}",
        )

        return TeachResponse(
            session_id=record.session_id,
            lesson=lesson,
            progress=progress,
            calls_used=record.calls_used,
            calls_limit=sessions.max_calls_per_session,
        )

    @app.post("/api/question", response_model=QuestionResponse)
    def create_question(req: QuestionRequest) -> QuestionResponse:
        record = sessions.get_session(req.session_id)
        valid_ids = {c.id for c in record.graph.concepts}

        default_concept = (
            record.graph.target
            if record.skip_lesson
            else (record.root_gap_concept_id or record.graph.target)
        )
        concept_id = req.concept_id or default_concept
        if concept_id not in valid_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": f"Unknown concept_id '{concept_id}' for this topic graph.",
                    "code": "INVALID_CONCEPT_ID",
                    "retryable": False,
                },
            )

        difficulty = req.difficulty or ("harder" if record.skip_lesson else "standard")

        sessions.check_budget(session_id=record.session_id, needed=1)
        question, verified, calls_made = gemini.generate_retest_question(
            graph=record.graph,
            concept_id=concept_id,
            difficulty=difficulty,
            accepts_code=record.accepts_code,
            diagnosis=record.diagnosis,
        )
        sessions.record_calls(calls_made, session_id=record.session_id)
        record.questions[question.id] = question

        return QuestionResponse(
            session_id=record.session_id,
            question=question.to_public(),
            verified=verified,
            calls_used=record.calls_used,
            calls_limit=sessions.max_calls_per_session,
        )

    @app.post("/api/evaluate", response_model=EvaluateResponse)
    def evaluate(req: EvaluateRequest) -> EvaluateResponse:
        record = sessions.get_session(req.session_id)
        question = record.questions.get(req.question_id)
        if question is None:
            raise HTTPException(
                status_code=404,
                detail={
                    "detail": f"Question '{req.question_id}' was not found in this session.",
                    "code": "QUESTION_NOT_FOUND",
                    "retryable": False,
                },
            )

        if question.question_type == "mcq":
            selected = (req.selected_option_id or "").strip().lower()
            if not selected:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": "Please select an answer option.",
                        "code": "MISSING_ANSWER",
                        "retryable": False,
                    },
                )
            correct_answer = (question.correct_option_id or "").strip().lower()
            is_correct = selected == correct_answer
            feedback = question.explanation or (
                "Correct!" if is_correct else f"The correct option is '{correct_answer}'."
            )
            sessions.check_budget(session_id=record.session_id, needed=1)
            ai_evaluation, calls_made = gemini.generate_final_evaluation(
                graph=record.graph,
                question=question,
                selected_option_id=selected,
                is_correct=is_correct,
                diagnosis=record.diagnosis,
                check_results=record.check_results,
                lesson=record.lesson,
                student_input=record.last_student_input,
            )
            sessions.record_calls(calls_made, session_id=record.session_id)
        else:
            written = (req.written_answer or "").strip()
            if not written:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": "Please enter your written answer before submitting.",
                        "code": "MISSING_ANSWER",
                        "retryable": False,
                    },
                )
            if len(written) > cfg.max_input_chars:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "detail": f"Answer is too long. Please keep it under {cfg.max_input_chars} characters.",
                        "code": "INPUT_TOO_LONG",
                        "retryable": False,
                    },
                )
            sessions.check_budget(session_id=record.session_id, needed=1)
            is_correct, feedback, ai_evaluation, calls_made = gemini.evaluate_written_answer(
                graph=record.graph,
                question=question,
                written_answer=written,
                diagnosis=record.diagnosis,
                check_results=record.check_results,
                lesson=record.lesson,
                original_student_input=record.last_student_input,
            )
            sessions.record_calls(calls_made, session_id=record.session_id)
            correct_answer = question.marking_guide

        if question.concept_id in record.concept_states:
            record.concept_states[question.concept_id] = make_concept_state(
                "correct" if is_correct else "incorrect"
            )
        record.retest_outcomes.append((question.concept_id, is_correct))
        record.gemini_insight = ai_evaluation.overall_assessment
        record.gemini_next_advice = ai_evaluation.study_tip

        next_id, next_name, next_reason = choose_next_concept(
            record.graph,
            record.concept_states,
            question.concept_id,
            passed=is_correct,
        )

        concept_names = {c.id: c.name for c in record.graph.concepts}
        concept_name = concept_names.get(question.concept_id, question.concept_id)
        checks_total = len(record.check_results)
        checks_correct = sum(1 for item in record.check_results if item.is_correct)
        score_percent = round(
            100 * (checks_correct + (1 if is_correct else 0)) / (checks_total + 1)
        )

        eval_outcome = (
            f"Passed re-test on {concept_name}"
            if is_correct
            else f"Needs more practice on {concept_name}"
        )
        progress = _build_and_record_progress(
            record,
            step="evaluate",
            label=f"Re-test evaluated: {concept_name}",
            outcome=eval_outcome,
            recommended_next=(next_id, next_name, next_reason),
        )

        return EvaluateResponse(
            session_id=record.session_id,
            question_id=question.id,
            concept_id=question.concept_id,
            concept_name=concept_name,
            is_correct=is_correct,
            score_percent=score_percent,
            checks_correct=checks_correct,
            checks_total=checks_total,
            feedback=feedback,
            correct_answer=correct_answer,
            ai_evaluation=ai_evaluation,
            concept_states=record.concept_states,
            next_concept_id=next_id,
            next_concept_name=next_name,
            next_step_reason=next_reason,
            progress=progress,
            calls_used=record.calls_used,
            calls_limit=sessions.max_calls_per_session,
        )

    # --- Serve Built Frontend Static Files (Single-Container Cloud Run) ---
    dist_dir = cfg.frontend_dist_dir
    if dist_dir.is_dir():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        resolved_dist = dist_dir.resolve()

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/") or full_path == "api":
                raise HTTPException(
                    status_code=404,
                    detail={
                        "detail": "API endpoint not found.",
                        "code": "NOT_FOUND",
                        "retryable": False,
                    },
                )
            candidate = (resolved_dist / full_path).resolve()
            if (
                full_path
                and candidate.is_file()
                and resolved_dist in candidate.parents
            ):
                return FileResponse(str(candidate))
            index_file = resolved_dist / "index.html"
            if index_file.is_file():
                return FileResponse(str(index_file))
            raise HTTPException(status_code=404, detail="Frontend build not found.")

    return app


app = create_app()
