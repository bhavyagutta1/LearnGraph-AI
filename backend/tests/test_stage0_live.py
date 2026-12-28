"""
Stage 0 Live Access Verification for LearnGraph AI.

Sends ONE minimal structured JSON call to `gemini-4-hydrogen` via `google-genai`
to verify credentials, model availability, latency, and Pydantic schema parsing.

Automatically skipped by pytest when neither GEMINI_API_KEY/GOOGLE_API_KEY nor
GOOGLE_GENAI_USE_VERTEXAI=true (+ GOOGLE_CLOUD_PROJECT) is configured.

Run directly:
    python backend/tests/test_stage0_live.py
Or via pytest:
    pytest -s backend/tests/test_stage0_live.py
"""

from __future__ import annotations

import time

import pytest
from pydantic import BaseModel, Field

from backend.app.config import ALLOWED_GEMINI_MODEL, get_settings


class _Stage0PingResponse(BaseModel):
    status: str = Field(..., min_length=1)
    model_echo: str = Field(..., min_length=1)
    one_line_summary: str = Field(..., min_length=1)


def _has_live_credentials() -> bool:
    return get_settings().gemini_configured


def run_stage0_live_check() -> tuple[_Stage0PingResponse, float]:
    from google import genai
    from google.genai import types

    settings = get_settings()
    if not settings.gemini_configured:
        raise RuntimeError(
            "No Gemini credentials configured. Set GEMINI_API_KEY (or "
            "GOOGLE_GENAI_USE_VERTEXAI=true with GOOGLE_CLOUD_PROJECT)."
        )

    assert settings.gemini_model == ALLOWED_GEMINI_MODEL

    if settings.use_vertexai:
        client = genai.Client(
            vertexai=True,
            project=settings.gcp_project,
            location=settings.gcp_location,
        )
    else:
        client = genai.Client(api_key=settings.api_key)

    config_kwargs: dict[str, object] = {
        "response_mime_type": "application/json",
        "response_schema": _Stage0PingResponse,
        "temperature": 0.0,
    }
    try:
        config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level="low")  # type: ignore[arg-type]
    except Exception:
        pass

    config = types.GenerateContentConfig(**config_kwargs)  # type: ignore[arg-type]

    start = time.perf_counter()
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=(
            "Return JSON confirming access to gemini-4-hydrogen with status='ok', "
            "model_echo='gemini-4-hydrogen', and a one-line summary."
        ),
        config=config,
    )
    elapsed_seconds = time.perf_counter() - start

    raw_text = (getattr(response, "text", None) or "").strip()
    assert raw_text, "Gemini returned an empty response."

    parsed = _Stage0PingResponse.model_validate_json(raw_text)
    return parsed, elapsed_seconds


@pytest.mark.skipif(
    not _has_live_credentials(),
    reason="Stage 0 live test skipped: GEMINI_API_KEY and GOOGLE_GENAI_USE_VERTEXAI are not set.",
)
def test_stage0_live_gemini_4_hydrogen() -> None:
    parsed, elapsed = run_stage0_live_check()
    print(f"\n[Stage 0] model={ALLOWED_GEMINI_MODEL} latency={elapsed:.2f}s response={parsed.model_dump_json()}")
    assert parsed.status.strip()
    assert parsed.one_line_summary.strip()


if __name__ == "__main__":
    result, latency = run_stage0_live_check()
    print(f"[Stage 0 OK] model={ALLOWED_GEMINI_MODEL} latency={latency:.2f}s")
    print(result.model_dump_json(indent=2))
