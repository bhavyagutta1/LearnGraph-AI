from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

ALLOWED_GEMINI_MODEL = "gemini-4-hydrogen"


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_int(value: str | None, default: int) -> int:
    if value is None or not value.strip():
        return default
    try:
        return int(value.strip())
    except ValueError:
        return default


def _parse_float(value: str | None, default: float) -> float:
    if value is None or not value.strip():
        return default
    try:
        return float(value.strip())
    except ValueError:
        return default


def resolve_gemini_model(raw_model: str | None = None) -> str:
    model = (raw_model if raw_model is not None else os.getenv("GEMINI_MODEL", ALLOWED_GEMINI_MODEL)).strip()
    if not model:
        model = ALLOWED_GEMINI_MODEL
    if "helium" in model.lower() or model != ALLOWED_GEMINI_MODEL:
        raise ValueError(
            f"Unsupported GEMINI_MODEL '{model}'. Only '{ALLOWED_GEMINI_MODEL}' is allowed."
        )
    return model


@dataclass(frozen=True)
class Settings:
    gemini_model: str
    use_vertexai: bool
    gcp_project: str
    gcp_location: str
    api_key: str
    max_input_chars: int
    max_topic_chars: int
    max_calls_per_session: int
    max_calls_per_day: int
    gemini_timeout_seconds: float
    base_dir: Path
    data_dir: Path
    frontend_dist_dir: Path

    @property
    def gemini_configured(self) -> bool:
        if self.use_vertexai:
            return bool(self.gcp_project)
        return bool(self.api_key)


def get_settings() -> Settings:
    base_dir = Path(__file__).resolve().parent.parent.parent
    data_dir = Path(os.getenv("LEARNGRAPH_DATA_DIR", str(base_dir / "backend" / "data")))
    frontend_dist_dir = Path(
        os.getenv("LEARNGRAPH_FRONTEND_DIST", str(base_dir / "frontend" / "dist"))
    )

    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    use_vertexai = _parse_bool(os.getenv("GOOGLE_GENAI_USE_VERTEXAI"), default=False)
    gcp_project = (os.getenv("GOOGLE_CLOUD_PROJECT") or "").strip()
    gcp_location = (os.getenv("GOOGLE_CLOUD_LOCATION") or "global").strip() or "global"

    return Settings(
        gemini_model=resolve_gemini_model(),
        use_vertexai=use_vertexai,
        gcp_project=gcp_project,
        gcp_location=gcp_location,
        api_key=api_key,
        max_input_chars=_parse_int(os.getenv("MAX_INPUT_CHARS"), 4000),
        max_topic_chars=_parse_int(os.getenv("MAX_TOPIC_CHARS"), 120),
        max_calls_per_session=_parse_int(os.getenv("MAX_CALLS_PER_SESSION"), 20),
        max_calls_per_day=_parse_int(os.getenv("MAX_CALLS_PER_DAY"), 200),
        gemini_timeout_seconds=_parse_float(os.getenv("GEMINI_TIMEOUT_SECONDS"), 30.0),
        base_dir=base_dir,
        data_dir=data_dir,
        frontend_dist_dir=frontend_dist_dir,
    )
