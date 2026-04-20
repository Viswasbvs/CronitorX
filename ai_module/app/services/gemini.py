"""
Gemini-powered ETL log analysis.

Sends the raw error log to Gemini and asks for structured JSON back.
Falls back gracefully if the API key is missing or the call fails.
"""

import json
import logging
from app.core.config import settings

logger = logging.getLogger(__name__)

_PROMPT_TEMPLATE = """
You are an expert ETL/data-pipeline engineer. Analyze the following error log and respond ONLY with a valid JSON object — no markdown, no explanation outside the JSON.

Error log:
\"\"\"{log}\"\"\"

Return exactly this structure:
{{
  "error_type": "<short category name, e.g. CONNECTION_TIMEOUT>",
  "severity": "<CRITICAL | HIGH | MEDIUM | LOW>",
  "summary": "<one sentence explaining what went wrong>",
  "possible_causes": ["<cause 1>", "<cause 2>", "<cause 3>"],
  "troubleshooting_steps": [
    "<step 1>",
    "<step 2>",
    "<step 3>",
    "<step 4>",
    "<step 5>"
  ],
  "prevention_tips": ["<tip 1>", "<tip 2>"]
}}
""".strip()


async def gemini_analyze(log_message: str) -> dict | None:
    """
    Call Gemini to analyze an ETL error log.
    Returns parsed dict on success, None if unavailable or on error.
    """
    api_key = settings.GEMINI_API_KEY
    if not api_key:
        logger.warning("GEMINI_API_KEY not set — skipping AI analysis")
        return None

    try:
        from google import genai  # lazy import — optional dependency

        client = genai.Client(api_key=api_key)
        prompt = _PROMPT_TEMPLATE.format(log=log_message)

        response = client.models.generate_content(
            model="gemini-2.0-flash-lite",
            contents=prompt,
        )

        raw = response.text.strip()

        # Strip markdown code fences if Gemini wraps the JSON
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()

        return json.loads(raw)

    except Exception as exc:
        logger.error("Gemini analysis failed: %s", exc)
        return None
