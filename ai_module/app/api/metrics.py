from fastapi import APIRouter, HTTPException, Query
from datetime import datetime, timedelta
from app.schemas.job import JobMetric
from app.core.database import get_db
from app.services.predictor import stream_update

router = APIRouter(prefix="/metrics", tags=["Metrics"])


async def _compute_derived(metric: JobMetric, db) -> dict:
    """
    Auto-compute history-based features from existing MongoDB data
    so callers don't have to calculate them manually.
    """
    job_name = metric.job_name
    org_id   = metric.org_id
    now      = metric.timestamp

    past = await db["JobMetric"].find(
        {"job_name": job_name, "org_id": org_id},
        {"status": 1, "execution_time": 1, "input_row_count": 1, "timestamp": 1, "_id": 0}
    ).sort("timestamp", -1).limit(200).to_list(length=200)

    # failure_rate_7d
    cutoff_7d  = (now - timedelta(days=7)).isoformat()
    recent_7d  = [d for d in past if d.get("timestamp", "") >= cutoff_7d]
    failure_rate_7d = (
        sum(1 for d in recent_7d if d["status"] == "failure") / len(recent_7d)
        if recent_7d else 0.0
    )

    # execution_time_deviation (z-score vs last 30 runs)
    exec_times = [d["execution_time"] for d in past[:30] if "execution_time" in d]
    if len(exec_times) >= 2:
        mean_et = sum(exec_times) / len(exec_times)
        std_et  = (sum((x - mean_et) ** 2 for x in exec_times) / len(exec_times)) ** 0.5
        exec_time_dev = (metric.execution_time - mean_et) / std_et if std_et > 0 else 0.0
    else:
        exec_time_dev = 0.0

    # consecutive_failures
    consecutive = 0
    for d in past:
        if d["status"] == "failure":
            consecutive += 1
        else:
            break

    # last_run_status
    last_run_status = 1 if (past and past[0]["status"] == "failure") else 0

    # days_since_last_failure
    last_fail = next((d for d in past if d["status"] == "failure"), None)
    days_since = (
        (now - datetime.fromisoformat(last_fail["timestamp"])).total_seconds() / 86400
        if last_fail else 30.0
    )

    # row_count_deviation
    row_counts = [d["input_row_count"] for d in past[:30] if d.get("input_row_count")]
    if len(row_counts) >= 2 and metric.input_row_count:
        mean_rc = sum(row_counts) / len(row_counts)
        std_rc  = (sum((x - mean_rc) ** 2 for x in row_counts) / len(row_counts)) ** 0.5
        row_dev = (metric.input_row_count - mean_rc) / std_rc if std_rc > 0 else 0.0
    else:
        row_dev = 0.0

    return {
        "failure_rate_7d":          round(failure_rate_7d, 4),
        "execution_time_deviation": round(exec_time_dev, 4),
        "consecutive_failures":     consecutive,
        "last_run_status":          last_run_status,
        "days_since_last_failure":  round(days_since, 2),
        "row_count_deviation":      round(row_dev, 4),
        "hour_of_day":              now.hour,
        "day_of_week":              now.weekday(),
    }


@router.post("", status_code=201)
async def ingest_metric(metric: JobMetric):
    db      = get_db()
    derived = await _compute_derived(metric, db)

    doc = metric.model_dump()
    doc["timestamp"] = doc["timestamp"].isoformat()
    # merge derived — only fill if not already provided by caller
    for k, v in derived.items():
        if doc.get(k) is None:
            doc[k] = v

    await db["JobMetric"].insert_one(doc)

    label = 1 if metric.status == "failure" else 0
    stream_update(doc, label)

    return {"message": "Metric ingested", "job_id": metric.job_id, "job_name": metric.job_name, "org_id": metric.org_id}


@router.get("")
async def list_metrics(
    org_id:   str = Query(None),
    job_name: str = Query(None),
    limit:    int = Query(100, le=1000),
):
    db    = get_db()
    query = {}
    if org_id:   query["org_id"]   = org_id
    if job_name: query["job_name"] = job_name
    docs = await db["JobMetric"].find(query, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(length=limit)
    return {"data": docs, "total": len(docs)}


@router.get("/stats/{job_name}")
async def job_stats(job_name: str, org_id: str = Query(None)):
    db    = get_db()
    query = {"job_name": job_name}
    if org_id:
        query["org_id"] = org_id
    docs = await db["JobMetric"].find(query, {"_id": 0}).to_list(length=10000)
    if not docs:
        raise HTTPException(status_code=404, detail="No metrics found for this job")
    total    = len(docs)
    failures = sum(1 for d in docs if d.get("status") == "failure")
    return {
        "job_name":                job_name,
        "org_id":                  org_id,
        "total_runs":              total,
        "failure_count":           failures,
        "failure_rate":            round(failures / total, 4),
        "avg_execution_time":      round(sum(d.get("execution_time", 0) for d in docs) / total, 2),
        "avg_cpu_usage":           round(sum(d.get("cpu_usage", 0) for d in docs) / total, 2),
        "avg_memory_usage":        round(sum(d.get("memory_usage", 0) for d in docs) / total, 2),
        "avg_failure_rate_7d":     round(sum(d.get("failure_rate_7d", 0) for d in docs) / total, 4),
        "avg_consecutive_failures":round(sum(d.get("consecutive_failures", 0) for d in docs) / total, 2),
    }
