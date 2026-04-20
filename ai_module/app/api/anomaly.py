from fastapi import APIRouter, HTTPException, Query
from app.schemas.job import AnomalyDetectRequest, AnomalyDetectResponse, AnomalyTrainResponse
from app.services.anomaly import detect_anomalies, train_anomaly_model
from app.core.database import get_db

router = APIRouter(prefix="/anomaly", tags=["Anomaly Detection"])


@router.post("/detect", response_model=AnomalyDetectResponse)
async def detect(req: AnomalyDetectRequest):
    """
    Run all four anomaly detectors on a single ETL metric.

    Detectors:
    - IsolationForest  → unusual execution_time / cpu / memory / row_count combination
    - Z-score          → per-metric statistical outlier vs job's own history
    - Missing runs     → expected cron fire times with no matching DB record (requires schedule)
    - Repeated failure → consecutive failures and burst failures within 1h window
    """
    db  = get_db()
    doc = req.model_dump()
    if doc.get("timestamp") is None:
        from datetime import datetime, timezone
        doc["timestamp"] = datetime.now(timezone.utc).isoformat()

    schedule = doc.pop("schedule", None)

    try:
        result = await detect_anomalies(doc, db, schedule=schedule)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/train", response_model=AnomalyTrainResponse)
async def train():
    """
    Train the IsolationForest model on all stored JobMetric data.
    Call this once after seeding data, then periodically (e.g. weekly).
    Z-score, missing-run, and repeated-failure detectors need no training.
    """
    db = get_db()
    try:
        result = await train_anomaly_model(db)
        return AnomalyTrainResponse(status="success", **result)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/report/{job_name}")
async def anomaly_report(
    job_name: str,
    org_id:   str = Query(None),
    hours:    int = Query(24, ge=1, le=168),
):
    """
    Scan the last N hours of stored metrics for a job and return all anomalies found.
    Useful for dashboards and scheduled health checks.
    """
    from datetime import datetime, timezone, timedelta

    db     = get_db()
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
    query  = {"job_name": job_name, "timestamp": {"$gte": cutoff}}
    if org_id:
        query["org_id"] = org_id

    docs = await db["JobMetric"].find(query, {"_id": 0}).sort("timestamp", -1).to_list(length=500)
    if not docs:
        return {
            "job_name": job_name, "org_id": org_id, "window_hours": hours,
            "runs_scanned": 0, "total_anomalies": 0, "anomalies": [],
        }

    flat_anomalies = []
    for doc in docs:
        result = await detect_anomalies(doc, db)
        for a in result.get("anomalies", []):
            flat_anomalies.append({
                "type":      a.get("type"),
                "severity":  a.get("severity", "").lower(),
                "message":   a.get("description") or a.get("message", ""),
                "timestamp": doc.get("timestamp"),
            })

    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    flat_anomalies.sort(key=lambda x: severity_order.get(x["severity"], 4))

    return {
        "job_name":       job_name,
        "org_id":         org_id,
        "window_hours":   hours,
        "runs_scanned":   len(docs),
        "total_anomalies": len(flat_anomalies),
        "anomalies":      flat_anomalies,
    }
