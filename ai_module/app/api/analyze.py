from fastapi import APIRouter
from app.schemas.job import LogAnalysisRequest, LogAnalysisResponse, AISuggestion
from app.services.log_analyzer import analyze_log
from app.services.gemini import gemini_analyze

router = APIRouter(prefix="/analyze", tags=["Log Analysis"])

@router.post("", response_model=LogAnalysisResponse)
async def analyze_error_log(req: LogAnalysisRequest):
    """
    Analyze an ETL error log.

    - Rule-based pattern matching (always runs, instant)
    - Gemini AI suggestion (runs if GEMINI_API_KEY is set, adds ai_suggestion field)
    """
    result = analyze_log(
        log_message=req.log_message,
        job_id=req.job_id,
        job_name=req.job_name,
    )

    ai_raw = await gemini_analyze(req.log_message)
    if ai_raw:
        result["ai_suggestion"] = AISuggestion(
            error_type=            ai_raw.get("error_type", "UNKNOWN"),
            severity=              ai_raw.get("severity", "MEDIUM"),
            summary=               ai_raw.get("summary", ""),
            possible_causes=       ai_raw.get("possible_causes", []),
            troubleshooting_steps= ai_raw.get("troubleshooting_steps", []),
            prevention_tips=       ai_raw.get("prevention_tips", []),
        )

    return result
